# PécsiPark: Architecture

This document describes the system as it is built. The original plan is in [01-scope-and-plan.md](01-scope-and-plan.md); the messages between the parts are in [03-communication.md](03-communication.md).

## 1. The parts

| Part | Port | Database | Responsibility |
| --- | --- | --- | --- |
| **Car Park Service** | 4001 | `carpark_db` | Owns the car parks (seeded from OpenStreetMap) and their occupancy. The only service that changes a free count. |
| **Gate Simulator** | 4002 | none | Plays the barrier gates: produces `gate.entered` / `gate.exited` events following a realistic daily demand curve. |
| **Finder Service** | 4003 | `finder_db` | Keeps occupancy history, works out trends and ranks the car parks for a driver. |
| **Alerts Service** | 4004 | `alerts_db` | Stores who watches which car park and creates alerts when a watched car park changes status. |
| **Web app / gateway** | 3000 | `web_db` | SvelteKit app: the PWA client, user accounts and sessions, the single public RPC API and the live event stream. |
| PostgreSQL | 5432 | | One server, one database per service. No service reads another service's tables. |
| RabbitMQ | 5672 | | Topic exchange `pecsipark.events` that carries every event. |

```mermaid
flowchart TB
    subgraph browser["Phone or desktop browser"]
        pwa["PécsiPark PWA<br/>(Svelte 5, @atom-forge/ui, Leaflet)"]
        sw["Service worker<br/>(app shell + map tile cache)"]
    end

    subgraph gateway["Web app (SvelteKit on Bun)"]
        rpcApi["/rpc<br/>public RPC API"]
        sse["/events<br/>Server-Sent Events"]
        users[("web_db<br/>users, sessions")]
    end

    subgraph services["Microservices (Bun)"]
        carpark["Car Park Service"]
        sim["Gate Simulator"]
        finder["Finder Service"]
        alerts["Alerts Service"]
    end

    mq[("RabbitMQ<br/>pecsipark.events")]
    cpdb[("carpark_db")]
    fdb[("finder_db")]
    adb[("alerts_db")]

    pwa -- "RPC (msgpack)" --> rpcApi
    sse -- "live events" --> pwa
    sw -.- pwa
    rpcApi --- users
    rpcApi -- "internal RPC" --> carpark & finder & alerts & sim
    mq -- "occupancy, car-park, alert events" --> sse

    sim -- "gate.*" --> mq
    mq -- "gate.*, sync.requested" --> carpark
    carpark -- "occupancy.updated, carpark.changed" --> mq
    mq -- "occupancy.updated, carpark.changed" --> finder & alerts
    alerts -- "alert.created" --> mq
    finder & alerts -- "sync.requested" --> mq

    carpark --- cpdb
    finder --- fdb
    alerts --- adb
```

Only the web app is meant to be public. The browser never talks to a microservice directly: every call goes through the gateway, which checks the session and the role first.

## 2. Inside a microservice

All four services share the same shape, built from `packages/service-kit` and the AtomForge libraries:

```mermaid
flowchart LR
    main["main.ts<br/>reads config, connects<br/>Postgres + RabbitMQ"] --> app["app.ts<br/>createApp()"]
    app --> runtime["Runtime layer<br/>config, db(), bus, now()"]
    runtime --> modules["Modules layer<br/>domain logic"]
    modules --> api["Api layer<br/>@atom-forge/rpc endpoints"]
    api --> http["service-kit HTTP server<br/>/health and /rpc"]
    modules -- "subscribe / publish" --> bus["EventBus<br/>RabbitBus or MemoryBus"]
```

- **Layers** come from `@atom-forge/laminar`: a layer only sees the layers below it, so the API cannot reach the database except through a module.
- **`createApp()`** takes its dependencies (`db`, `bus`, `now`) as arguments. The tests pass a real test database, an in-memory `MemoryBus` and a fake clock, and call the RPC handler in-process.
- **Pure rules** (status, trend, ranking, alert transitions, demand curve) live in small modules without I/O and have their own unit tests.
- **Configuration** is read with `@atom-forge/env-reader` from the environment or a local `.env`.
- **Database access** uses Prisma 8 (`@prisma/orm-postgres`). Each service has its own `prisma/contract.prisma`; `prisma db update` brings the schema up to date on start-up.

### Car Park Service
- Seeds the five MIK car parks from `seed/mik-car-parks.json` (outlines from OpenStreetMap, capacity estimated as area ÷ 25 m²) on first start.
- Keeps the car parks in memory and applies gate events **one at a time** through a queue, so two cars at the same moment cannot both take the last space. Impossible events (exit from an empty car park, entry into a full one) are clamped and logged.
- Publishes `occupancy.updated` after every change and `carpark.changed` when an admin edits a car park.

### Gate Simulator
- A simulated clock runs at `SIM_SPEED` × real time (60 = one hour per minute), starting at `SIM_START_HOUR` if set.
- Each tick it reads the demand curve for the simulated hour (morning rush around 8:00, emptying in the afternoon, weekends at 25%), compares it with the current occupancy of each car park and emits entries or exits. Car parks closer to the faculty are more attractive.
- The admin page can pause it, change the speed or jump to the morning rush.

### Finder Service
- Stores an occupancy sample per car park at most every `SAMPLE_INTERVAL_SECONDS`, and prunes samples older than `HISTORY_DAYS`.
- **Trend:** compares the current free count with the oldest sample of the last 15 minutes. A change smaller than 2 spaces or 5% of the capacity counts as steady.
- **Ranking:** projects the free spaces at arrival from the trend, then scores each car park: `2 × min(expected free, 20) + 20 × expected share free − 3 × walking minutes`. Closed car parks and those expected to be full go last, with a "likely full on arrival" flag.
- Walking time is the straight-line distance × 1.3 (route factor) at 80 m per minute.

### Alerts Service
- `alertForTransition(previous, next)` decides whether a status change is worth an alert: full → free again, available → filling up / full, closed, reopened. The first status after a restart never triggers one.
- A cooldown (`ALERT_COOLDOWN_MINUTES`) stops a car park that hovers around a threshold from sending an alert every minute.
- Publishes `alert.created`, which the gateway forwards only to the owner's live stream.

## 3. Inside the web app

The web app started from the `atom-forge/skeleton` template and keeps its server structure:

```mermaid
flowchart LR
    config["Config<br/>env"] --> svc["Services<br/>Prisma, service clients,<br/>RabbitMQ"]
    svc --> mods["Modules<br/>users, live hub, gateway"]
    mods --> support["ApiSupport<br/>session cookie, guards"]
    support --> apis["Api<br/>auth, parking, watching,<br/>admin, system"]
```

- **Auth:** e-mail + password (hashed with `Bun.password`, argon2). A session is a random token in an `HttpOnly` cookie; the database stores only its SHA-256 hash. An unknown e-mail and a wrong password take the same time and give the same error. An admin account is created or reset from `ADMIN_EMAIL` / `ADMIN_PASSWORD` at start-up.
- **Authorisation:** every request runs the session middleware; `watching.*` requires a signed-in user and `admin.*` requires the admin role. The user id passed to the Alerts Service always comes from the session, never from the browser.
- **Forwarding:** the gateway calls the services with typed `@atom-forge/rpc` clients. A service error is passed on with its code; a service that is down becomes `SERVICE_UNAVAILABLE` with a readable message instead of a crash.
- **Live hub:** one RabbitMQ subscription per gateway process feeds an in-memory hub that writes Server-Sent Events to every open `/events` stream. Car-park events go to everyone; alerts only to the streams of their user. A comment line every 25 seconds keeps proxies from closing idle streams.

### Client
- SvelteKit with `ssr = false`: the app is a single-page PWA shell.
- Pages: **Map** (Leaflet with the real car-park outlines coloured by status, plus a list), **Find parking** (ranking with walking time and trend), **Watching** (watches and alert history), **Admin** (capacity, open/closed, simulator controls, 12-hour occupancy chart), **Sign in** and **Create account**.
- UI components from `@atom-forge/ui`, icons from `lucide-svelte`, light and dark theme, teal accent.
- The parking store keeps the last known state in `localStorage` and shows it straight away, then reconnects to `/events` with back-off.

### PWA
- `manifest.webmanifest` with regular and maskable icons, so it installs on Android, iOS and desktop.
- The service worker precaches the built app and static files, caches OpenStreetMap tiles (cache-first, capped), never caches `/rpc` or `/events`, and falls back to the app shell for navigations when offline.

## 4. Deployment

`docker compose up --build` starts everything from one image of the Bun workspace (see [05-running-and-testing.md](05-running-and-testing.md)).

```mermaid
flowchart LR
    subgraph compose["docker compose"]
        pg[("postgres:17<br/>4 databases")]
        rmq[("rabbitmq:4")]
        cp["car-park :4001"]
        gs["gate-simulator :4002"]
        fi["finder :4003"]
        al["alerts :4004"]
        web["web :3000"]
    end
    user(("Browser")) --> web
    web --> cp & gs & fi & al
    cp & fi & al --- pg
    web --- pg
    cp & gs & fi & al & web --- rmq
```

Without Docker, `bun run local` runs the same services in one process with an embedded PostgreSQL and an in-process event bus instead of RabbitMQ.

Each container runs `docker/start.sh`, which retries `prisma db update` until Postgres accepts connections and then starts the service. If RabbitMQ goes away, a service exits and Docker restarts it; on start-up the consumers publish `sync.requested`, so they catch up with the current state.

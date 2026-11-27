# PécsiPark: Scope and Plan

PécsiPark helps students and staff **find a car park with free spaces around the University of Pécs Faculty of Engineering and Information Technology (PTE MIK)**, Boszorkány út 2, Pécs. You open the app on your phone (it installs as a PWA, a progressive web app) and see every car park near the faculty on a map. Each one shows how many spaces are free right now, whether it is filling up, and how far it is to walk to the faculty. The app also suggests the best car park, and it can alert you when a car park you are watching gets free spaces again.

The system has no real sensors. A simulator plays the role of the entry and exit gate counters, so the whole system runs on one laptop with `docker compose up`.

> Course: Programming 5, individual project. Requirements: 3 to 4 microservices plus a client, any language, real-time communication, documentation in `docs/`, all diagrams in Mermaid. The UI is in English.

---

## 1. Goals

| # | Goal | How we know it works |
|---|------|----------------------|
| G1 | Show live free spaces for every car park near MIK | A car park's free count on the map changes within 2 seconds of a simulated car entering or leaving |
| G2 | Recommend where to park | "Find parking" returns a ranked list based on free spaces, trend and walking distance |
| G3 | Alert users | A user who watches a full car park gets an in-app alert when it has free spaces again. Watchers are also alerted when it is nearly full |
| G4 | Installable mobile experience | The app installs as a PWA on Android or iOS and opens the last-known map offline |
| G5 | Clean microservice design | 4 services, each with its own data, communicating through RabbitMQ events |

## 2. Scope

### In scope (MVP)
- **Area:** car parks around the PTE MIK campus (see section 6).
- A map of the car parks, coloured by how full they are: **green** (plenty of space), **amber** (filling up) and **red** (full).
- A list view with free and total spaces, a trend arrow (filling or emptying over the last 15 minutes) and walking time.
- Live updates pushed to the browser.
- **Find parking:** ranks the car parks for "now" from the faculty entrance or from the user's GPS position.
- **Watch a car park:** in-app alerts for "free spaces again" and "almost full".
- Sign in (needed only for watches and alerts). Browsing works without an account.
- Admin page: edit capacity, close or reopen a car park (for example during an event), and see an occupancy chart for today.
- PWA: a manifest, a service worker, offline cache of the last-known state, and "Add to Home Screen".

### Stretch goals (only if time allows)
- Car parks around other PTE campuses (Ifjúság útja, the Medical School on Szigeti út, the Faculty of Business and Economics on Rákóczi út).
- Web Push notifications when the app is closed.
- "Will it be full when I arrive?" forecast from history, for example "arriving in 20 min".
- Busiest-hours heatmap per weekday.

### Out of scope
- Booking or reserving spaces, and individual parking-space tracking.
- Payments.
- Real sensors or hardware.
- Native mobile apps (the PWA covers mobile).

---

## 3. Tech stack

The project is based on the **AtomForge** building blocks (https://atomforge.eu, GitHub: `atom-forge`). They are free for non-commercial use, which covers a university project.

| Layer | Choice | AtomForge piece |
|-------|--------|-----------------|
| Language | TypeScript everywhere | – |
| Runtime and package manager | Bun | used by the AtomForge skeleton |
| Web client and gateway | SvelteKit (Svelte 5 runes), started from the **`atom-forge/skeleton`** template | `skeleton` |
| UI components and design | AtomForge UI on Tailwind CSS 4 (semantic theme tokens, light and dark), including its cards, tables, charts and heatmap | `@atom-forge/ui` |
| Client to gateway API | Typed RPC with Zod validation | `@atom-forge/rpc` |
| Service internals | Layered architecture (Config → Services → Modules → Api) | `@atom-forge/laminar` |
| Config | Validated `.env` reading | `@atom-forge/env-reader` |
| Dates | "Updated 5 s ago" and chart labels | `@atom-forge/date-format` |
| Database | PostgreSQL, one database per service that keeps data, Prisma 8 | Prisma, as in the skeleton |
| Messaging | RabbitMQ (topic exchange `pecsipark.events`) | – |
| Live updates to the browser | Server-Sent Events (SSE) from the gateway | – |
| Map | Leaflet with OpenStreetMap tiles. Car-park outlines imported from OSM | – |
| PWA | SvelteKit's built-in service worker (`src/service-worker.ts`) and a web app manifest | – |
| Running it | Docker Compose | – |

The skeleton's rules say UI text should be in Hungarian. This project overrides that rule: all UI text is in English.

Why SSE rather than WebSocket: the browser only needs to *receive* live updates, because actions go through RPC. SSE works natively in a SvelteKit endpoint, reconnects by itself and plays well with the PWA service worker.

---

## 4. Architecture

### 4.1 Components

| Component | Responsibility | Owns | Talks to |
|-----------|----------------|------|----------|
| **Web app and gateway** (SvelteKit) | Serves the PWA, signs users in, exposes RPC to the browser, streams live events over SSE. Not counted as a microservice | `web_db` (users, sessions) | All services over HTTP. RabbitMQ (subscribes to events and forwards them to SSE) |
| **Car Park Service** | The list of car parks (name, OSM outline, capacity, open or closed) and the **current occupancy** of each one. Applies gate events and announces the new free count | `carpark_db` | Consumes `gate.*`. Publishes `occupancy.updated` and `carpark.changed` |
| **Gate Simulator** | Pretends to be the entry and exit counters. Cars arrive and leave following a daily curve (busy 8 to 10 AM, quiet in the evening). It has a speed-up switch for demos | – (stateless) | Publishes `gate.entered` and `gate.exited` |
| **Finder Service** | Keeps a rolling history of occupancy, works out the trend (filling or emptying), and ranks car parks for a starting point by free spaces, trend and walking distance | `finder_db` (occupancy history) | Consumes `occupancy.updated` and `carpark.changed`. Answers `finder.recommend` over HTTP |
| **Alerts Service** | Stores users' watches and decides when to alert ("free spaces again", "almost full", "closed") | `alerts_db` (watches, notifications) | Consumes `occupancy.updated` and `carpark.changed`. Publishes `alert.created` |

### 4.2 Container diagram

```mermaid
flowchart TB
    pwa["PWA client<br/>(SvelteKit + AtomForge UI + Leaflet)"]

    subgraph web["Web app / Gateway (SvelteKit, Bun)"]
        rpc["/rpc<br/>@atom-forge/rpc"]
        sse["/events<br/>SSE stream"]
    end

    mq[("RabbitMQ<br/>pecsipark.events")]

    subgraph services["Microservices (Bun + Laminar + RPC)"]
        carpark["Car Park Service"]
        gate["Gate Simulator"]
        finder["Finder Service"]
        alerts["Alerts Service"]
    end

    webDb[("web_db")]
    carparkDb[("carpark_db")]
    finderDb[("finder_db")]
    alertsDb[("alerts_db")]

    pwa -- "actions (HTTPS / RPC)" --> rpc
    sse -- "live updates (SSE)" --> pwa

    rpc --> carpark
    rpc --> finder
    rpc --> alerts

    gate -- "gate.entered / gate.exited" --> mq
    mq --> carpark
    carpark -- "occupancy.updated / carpark.changed" --> mq
    mq --> finder
    mq --> alerts
    alerts -- "alert.created" --> mq
    mq --> sse

    web --- webDb
    carpark --- carparkDb
    finder --- finderDb
    alerts --- alertsDb
```

The rules:
- The browser only talks to the gateway.
- No service reads another service's database.
- Services never call each other directly. They only exchange events through RabbitMQ. The Finder Service builds its own copy of the occupancy data from events.

### 4.3 Car-park status

Each car park's colour comes from its free spaces. The thresholds can be configured.

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> FillingUp: free < 25%
    FillingUp --> Available: free >= 25%
    FillingUp --> Full: free = 0
    Full --> FillingUp: a car leaves
    Available --> Closed: admin closes
    FillingUp --> Closed: admin closes
    Full --> Closed: admin closes
    Closed --> Available: admin reopens
```

### 4.4 A car leaves a full car park and a watcher is alerted

```mermaid
sequenceDiagram
    participant S as Gate Simulator
    participant MQ as RabbitMQ
    participant C as Car Park Service
    participant F as Finder Service
    participant A as Alerts Service
    participant G as Gateway
    actor U as Student (PWA)

    S-)MQ: gate.exited (lot = MIK East)
    MQ-)C: gate.exited
    C->>C: occupied 60 to 59, free 0 to 1
    C-)MQ: occupancy.updated (free = 1, status = FillingUp)
    MQ-)G: occupancy.updated
    G--)U: SSE: MIK East is amber, 1 free (every open client)
    MQ-)F: occupancy.updated
    F->>F: store sample, update trend
    MQ-)A: occupancy.updated
    A->>A: watch "notify me when free" matches
    A-)MQ: alert.created (user U)
    MQ-)G: alert.created
    G--)U: SSE: "MIK East has free spaces again"
```

### 4.5 Finding parking

```mermaid
sequenceDiagram
    actor U as Student (PWA)
    participant G as Gateway
    participant F as Finder Service

    U->>G: rpc finder.recommend(from = MIK entrance or GPS)
    G->>F: POST /recommend
    F->>F: score = free spaces + trend - walking time
    F-->>G: ranked car parks
    G-->>U: "1. MIK Main: 14 free, 2 min walk ..."
```

### 4.6 Events

| Event | Publisher | Consumers | Payload (Zod schema in `packages/contracts`) |
|-------|-----------|-----------|-----------------------------------------------|
| `gate.entered` / `gate.exited` | Gate Simulator | Car Park | `carParkId, at` |
| `occupancy.updated` | Car Park | Finder, Alerts, Gateway | `carParkId, occupied, capacity, free, status, at` |
| `carpark.changed` | Car Park | Finder, Alerts, Gateway | `carParkId, name, capacity, closed, at` |
| `alert.created` | Alerts | Gateway | `userId, carParkId, kind, text, at` |

---

## 5. Data model (first draft)

```mermaid
erDiagram
    CAR_PARK ||--|| OCCUPANCY : "current state"
    CAR_PARK {
        string id
        string name
        string osmWayId
        json outline
        float lat
        float lon
        int capacity
        boolean closed
    }
    OCCUPANCY {
        string carParkId
        int occupied
        datetime updatedAt
    }
    OCCUPANCY_SAMPLE {
        string carParkId
        int free
        datetime at
    }
    WATCH {
        string id
        string userId
        string carParkId
        string kind "free_again | almost_full"
    }
    ALERT {
        string id
        string userId
        string carParkId
        string text
        boolean read
    }
```

CAR_PARK and OCCUPANCY live in `carpark_db`. OCCUPANCY_SAMPLE lives in `finder_db`. WATCH and ALERT live in `alerts_db`. Because each service has its own database, `carParkId` and `userId` are plain IDs with no foreign keys across services.

---

## 6. Map data: car parks around PTE MIK

The data comes from OpenStreetMap (© OpenStreetMap contributors, ODbL), found through the Nominatim search API. The MIK campus (OSM way `230189999`) is centred at **46.08035, 18.21251**.

| Seed name | OSM way | Centre (lat, lon) | Location | Capacity (estimate) |
|-----------|---------|-------------------|----------|---------------------|
| MIK Main | `985424371` | 46.08062, 18.21070 | Boszorkány út entrance | 60 |
| MIK South | `985424373` | 46.08022, 18.21072 | Bálicsi út, next to the main car park | 25 |
| MIK East | `985424376` | 46.07976, 18.21328 | Damjanich utca | 40 |
| MIK North | `415353897` | 46.08140, 18.21253 | Bornemissza Gergely utca | 30 |
| Jurisics utca | `695983584` | 46.08186, 18.21021 | Just north of campus | 35 |

OSM has no capacity for these car parks, so the capacities above are placeholders. Plan for the data:
1. A seed script downloads each car park's outline from OSM once and saves it to `services/car-park/seed/mik-car-parks.json`, which is committed to the repo. The app never calls OSM at runtime.
2. Capacities are rough estimates, for example from counting spaces on the satellite view. They can be edited in the admin page.
3. If the OSM outlines are messy, the fallback is to place a single pin for each car park by hand. The app only needs a point, a name and a capacity.
4. Other campuses (stretch) are just more entries in the same file.

---

## 7. Repository layout

The course asks for everything in `project/`, with a README and a `docs/` folder.

```
README.md                    # short pointer to project/
project/
├── README.md                # description, results, weekly timeline
├── docker-compose.yml
├── docs/
│   ├── 01-scope-and-plan.md # this file
│   ├── 02-architecture.md
│   ├── 03-communication.md  # events and sequence diagrams
│   ├── 04-data-model.md
│   ├── 05-api-reference.md
│   └── 06-running-and-testing.md
├── apps/
│   └── web/                 # SvelteKit PWA + gateway (from atom-forge/skeleton)
├── services/
│   ├── car-park/
│   ├── gate-simulator/
│   ├── finder/
│   └── alerts/
└── packages/
    ├── contracts/           # shared Zod schemas, event names and domain rules
    └── service-kit/         # event bus (RabbitMQ / in-memory), HTTP server, config helpers
```

Each service uses the same small Bun template, with shared helpers in `packages/service-kit`: `@atom-forge/env-reader` config, Laminar layers, an `@atom-forge/rpc` HTTP handler, Prisma where the service keeps data, an `amqplib` consumer and publisher, a `/health` endpoint, and a Dockerfile.

---

## 8. Weekly plan

Replace the week numbers with real dates once the submission deadline is known. Each task goes on the GitHub Projects board (Todo → In progress → Done).

| Week | Goal / Milestone | Verifiable result |
|------|------------------|-------------------|
| 1 | Repo, plan and skeleton | Repo created, this document in `project/docs/`, Kanban board set up, `apps/web` started from `atom-forge/skeleton` with English UI, Docker Compose with Postgres and RabbitMQ runs |
| 2 | Car Park Service and map | OSM seed for the 5 car parks, `carPark.list` RPC, Leaflet map shows the car parks with name and capacity |
| 3 | Gate Simulator and live updates | Simulator follows the daily curve, Car Park Service updates occupancy, and the SSE stream changes the colours and counts live in two browsers at once |
| 4 | Finder Service | Occupancy history, trend arrows, `finder.recommend` ranks car parks from the MIK entrance or GPS, "Find parking" screen |
| 5 | Sign-in and Alerts Service | Skeleton auth works, users can watch a car park, and "free again" and "almost full" alerts arrive live in a notification panel |
| 6 | Admin page | Edit capacity, close or reopen a car park (everyone sees it live), today's occupancy chart |
| 7 | PWA | Manifest, icons, service worker. Installs on a phone and opens the last-known state offline with a "last updated" note |
| 8 | Polish, tests and documentation | Unit tests for occupancy, trend and ranking rules, an end-to-end demo script, all docs and Mermaid diagrams final, screenshots or demo video in README |
| 9 (buffer) | Stretch goals or catch-up | Another campus, Web Push, or the "full when I arrive?" forecast |

## 9. Risks

| Risk | Mitigation |
|------|------------|
| AtomForge packages are new (Svelte 5, Prisma 8 release candidates) and may change | Pin the exact versions from the skeleton's `bun.lock` and follow the skeleton's `CLAUDE.md` and `+ai-rules/` conventions, apart from the UI language |
| OSM outlines are messy or missing | One hand-placed pin per car park is enough (section 6) |
| Occupancy drifts out of range (below 0 or above capacity) | Car Park Service clamps the count and ignores impossible events. A test covers it |
| Events lost if a service is down | Durable RabbitMQ queues and manual acknowledgements. Finder and Alerts can rebuild their state from the next `occupancy.updated` |
| Too much work for one person | The order above delivers a working live map by week 3. Alerts can be merged into Finder to keep 3 services if needed |

## 10. Demo scenario (for the presentation)

1. `docker compose up`, then open the PWA on a laptop and on a phone.
2. Run the simulator at 10× speed. The car parks fill up for the "morning rush" and the colours change live on both screens.
3. Tap **Find parking**. The ranking changes as car parks fill up.
4. On the phone, watch a full car park. A car leaves and the alert arrives right away.
5. Admin: close MIK North. It turns grey for everyone and drops out of the ranking.
6. Turn off wifi on the phone. The installed PWA still opens with the last-known state.

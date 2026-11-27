# PécsiPark: Running and testing

## 1. Run everything with Docker (recommended)

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with the compose plugin).

```sh
cd project
docker compose up --build
```

Open **http://localhost:3000**. The admin account is `admin@pecsipark.local` / `change-me-please` (change it with `ADMIN_EMAIL` / `ADMIN_PASSWORD`).

| Variable | Default | Effect |
| --- | --- | --- |
| `SIM_SPEED` | `1` | Simulated minutes per real minute. `60` plays a whole day in 24 minutes. |
| `SIM_START_HOUR` | real time | Start the simulated day at this hour, e.g. `7` for the morning rush. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | see above | The admin account created or reset at start-up. |

```sh
SIM_SPEED=60 SIM_START_HOUR=7 docker compose up --build             # macOS / Linux
$env:SIM_SPEED=60; $env:SIM_START_HOUR=7; docker compose up --build # Windows PowerShell
```

`docker compose down` stops it, and `docker compose down -v` also deletes the data. The RabbitMQ management UI is at http://localhost:15672 (guest / guest); the services answer `GET /health` on ports 4001 to 4004.

## 2. Run without Docker

Needs only [Bun](https://bun.sh) 1.4+ (Windows, macOS or Linux).

```sh
cd project
bun install
bun run local          # first run: creates the database and builds the web app (1-2 minutes)
```

Open **http://localhost:3000**. `bun run local` starts an embedded PostgreSQL (its files are in `project/.local/`), brings the four schemas up to date and runs the four services and the web app in one process. Instead of RabbitMQ they share an in-process event bus (`RABBITMQ_URL=memory`); the rest is the same code as in Docker. `SIM_SPEED`, `SIM_START_HOUR`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` work the same way. Flags: `--build` rebuilds the web app after a change, `--reset` starts with an empty database. Ctrl+C stops everything.

## 3. Run for development

Needs [Bun](https://bun.sh) 1.4+, PostgreSQL and RabbitMQ (for example from the compose file: `docker compose up -d postgres rabbitmq`, after publishing their ports, or local installs).

```sh
cd project
bun install
```

Each service and the web app reads a `.env` file in its folder (see `.env.example` in `apps/web`). For each one with a database:

```sh
cd services/car-park        # likewise services/finder, services/alerts, apps/web
bun run db:update           # create or update the tables
bun run dev                 # services: watch mode; web app: Vite on http://localhost:5173
```

The Gate Simulator needs no database: `cd services/gate-simulator && bun run dev`.

## 4. Tests

```mermaid
flowchart LR
    unit["Unit tests<br/>pure rules, bus, hub, forwarding"] --> integ["Integration tests<br/>service + real Postgres + MemoryBus,<br/>RPC called in-process"] --> e2e["End-to-end check<br/>the running system,<br/>through the gateway"]
```

| Command (in `project/`) | What runs | Needs |
| --- | --- | --- |
| `bun run test:unit` | 86 unit tests in 17 files | nothing |
| `bun test` | unit + integration tests (115 in total) | the test databases below; without them the integration tests skip themselves |
| `bun run e2e` | the 20-step end-to-end check | the system running (section 1 or 2) |
| `bun run check` | type checks of every package (`tsc`, `svelte-check`) | nothing |

### Integration tests

Each one uses its own throwaway database, named by an environment variable:

| Variable | Tests |
| --- | --- |
| `CARPARK_TEST_DATABASE_URL` | Car Park Service: seeding, gate events, clamping, admin updates, sync |
| `FINDER_TEST_DATABASE_URL` | Finder Service: sampling, trends, ranking, history, pruning |
| `ALERTS_TEST_DATABASE_URL` | Alerts Service: watches, alert rules end to end, cooldown, per-user isolation |
| `WEB_TEST_DATABASE_URL` | Web gateway: registration, login, sessions, expiry, admin bootstrap |

The tests **delete all rows** in these databases, so never point them at real data. One way to get them:

```sh
docker run -d --name pecsipark-testdb -p 55432:5432 -e POSTGRES_PASSWORD=test mirror.gcr.io/library/postgres:17-alpine
for db in carpark_test finder_test alerts_test web_test; do
  docker exec pecsipark-testdb createdb -U postgres $db
done

# create the tables once (and after a schema change)
(cd services/car-park && DATABASE_URL=postgres://postgres:test@localhost:55432/carpark_test bun run db:update)
(cd services/finder   && DATABASE_URL=postgres://postgres:test@localhost:55432/finder_test  bun run db:update)
(cd services/alerts   && DATABASE_URL=postgres://postgres:test@localhost:55432/alerts_test  bun run db:update)
(cd apps/web          && DATABASE_URL=postgres://postgres:test@localhost:55432/web_test     bun run db:update)

export CARPARK_TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/carpark_test
export FINDER_TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/finder_test
export ALERTS_TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/alerts_test
export WEB_TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/web_test
bun test
```

### What the end-to-end check does

```mermaid
sequenceDiagram
    participant T as e2e script
    participant GW as Web gateway
    T->>GW: list car parks, get a recommendation (anonymous)
    T->>GW: watch without signing in (expect PERMISSION_DENIED)
    T->>GW: register, me, try the admin API (expect PERMISSION_DENIED)
    T->>GW: watch MIK Main, open /events
    T->>GW: admin signs in and closes MIK Main
    GW-->>T: SSE occupancy {status: closed}
    GW-->>T: SSE alert {kind: closed}
    T->>GW: unread count ≥ 1, reopen MIK Main, sign out, me = null
```

`E2E_BASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` override the defaults.

## 5. Demo script (about 5 minutes)

1. Start with `SIM_SPEED=60 SIM_START_HOUR=7` and open the map: the car parks fill up during the morning rush.
2. **Find parking**: the best choice changes as the near car parks fill up; set "I arrive" to 15 minutes to see a car park flagged as likely full.
3. Create an account and press **Tell me when free** on a full car park.
4. In a second browser, sign in as admin and close that car park: the alert pops up in the first browser at once, and the bell shows it.
5. Admin page: change a capacity, show the occupancy chart, jump the simulator to the morning rush.
6. On a phone: **Add to Home Screen**, open it in airplane mode, and it still shows the last known state.

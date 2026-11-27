# PécsiPark: Communication

The parts talk in two ways:

- **Events** over RabbitMQ, for everything that *happened* (a car entered, a car park filled up, an alert was created). The sender does not know who listens.
- **RPC** over HTTP (`@atom-forge/rpc`, msgpack bodies), for *questions and commands* that need an answer right away: the browser asking the gateway, and the gateway asking a service.

All event payloads are validated with Zod schemas from `packages/contracts`. A message that fails validation is logged and dropped, never retried forever.

## 1. RabbitMQ setup

```mermaid
flowchart LR
    sim["Gate Simulator"] -- "gate.entered<br/>gate.exited" --> ex{{"topic exchange<br/>pecsipark.events"}}
    cp["Car Park Service"] -- "occupancy.updated<br/>carpark.changed" --> ex
    al["Alerts Service"] -- "alert.created" --> ex
    fi["Finder Service"] -- "sync.requested" --> ex
    al -- "sync.requested" --> ex

    ex -- "gate.*<br/>sync.requested" --> qcp[["car-park queue"]] --> cp
    ex -- "occupancy.updated<br/>carpark.changed" --> qfi[["finder queue"]] --> fi
    ex -- "occupancy.updated<br/>carpark.changed" --> qal[["alerts queue"]] --> al
    ex -- "occupancy.updated<br/>carpark.changed<br/>alert.created" --> qweb[["exclusive, auto-delete<br/>queue per gateway"]] --> web["Web gateway"]
```

- Each service has one **durable queue** bound to the routing keys it needs, so events wait while the service restarts.
- Messages are **acknowledged manually** after they have been handled. A message whose handler throws is rejected without requeue, so a poison message cannot block the queue.
- The gateway uses a **temporary queue**: a browser only cares about what happens while it is connected.
- Tests use `MemoryBus`, an in-memory implementation of the same `EventBus` interface.

## 2. Events

| Routing key | Sent by | Received by | Payload |
| --- | --- | --- | --- |
| `gate.entered` | Gate Simulator | Car Park | `carParkId`, `at` |
| `gate.exited` | Gate Simulator | Car Park | `carParkId`, `at` |
| `occupancy.updated` | Car Park | Finder, Alerts, gateway | `carParkId`, `occupied`, `capacity`, `free`, `closed`, `status`, `at` |
| `carpark.changed` | Car Park | Finder, Alerts, gateway | `carParkId`, `name`, `lat`, `lon`, `capacity`, `closed`, `at` |
| `alert.created` | Alerts | gateway | `alertId`, `userId`, `carParkId`, `kind`, `text`, `at` |
| `sync.requested` | Finder, Alerts (on start-up) | Car Park | `service`, `at` |

`status` is one of `available`, `filling_up` (under 25% free), `full`, `closed`. `kind` is one of `free_again`, `almost_full`, `closed`, `reopened`.

## 3. Main flows

### 3.1 A car enters, everyone sees it

```mermaid
sequenceDiagram
    participant Sim as Gate Simulator
    participant MQ as RabbitMQ
    participant CP as Car Park Service
    participant F as Finder Service
    participant A as Alerts Service
    participant GW as Web gateway
    participant B as Browser

    Sim->>MQ: gate.entered {carParkId: mik-main}
    MQ->>CP: gate.entered
    CP->>CP: occupied + 1 (one event at a time), save
    CP->>MQ: occupancy.updated {free: 2, status: filling_up}
    par
        MQ->>F: occupancy.updated
        F->>F: store a sample (throttled), update trend
    and
        MQ->>A: occupancy.updated
        A->>A: available → filling_up? alert watchers of "almost full"
    and
        MQ->>GW: occupancy.updated
        GW-->>B: SSE event: occupancy
    end
```

### 3.2 An admin closes a car park and a watcher is alerted

```mermaid
sequenceDiagram
    participant Admin as Admin browser
    participant GW as Web gateway
    participant CP as Car Park Service
    participant MQ as RabbitMQ
    participant A as Alerts Service
    participant U as Watcher's browser

    Admin->>GW: RPC admin.updateCarPark {id, closed: true}
    GW->>GW: session middleware, requireAdmin
    GW->>CP: RPC carParks.update
    CP->>MQ: carpark.changed, occupancy.updated {status: closed}
    CP-->>GW: updated car park
    GW-->>Admin: OK
    MQ->>A: occupancy.updated
    A->>A: alertForTransition(filling_up, closed) = closed, cooldown check
    A->>A: save Alert for every watcher
    A->>MQ: alert.created {userId}
    MQ->>GW: alert.created
    GW-->>U: SSE event: alert (only to this user's streams)
```

### 3.3 A service starts after the Car Park Service

Finder and Alerts keep their own copy of the car parks. When one of them starts, it asks for a full re-announcement instead of reading the Car Park Service's database:

```mermaid
sequenceDiagram
    participant F as Finder (starting)
    participant MQ as RabbitMQ
    participant CP as Car Park Service
    F->>MQ: sync.requested {service: finder}
    MQ->>CP: sync.requested
    loop every car park
        CP->>MQ: carpark.changed
        CP->>MQ: occupancy.updated
    end
    MQ->>F: carpark.changed / occupancy.updated
```

The other consumers receive the same announcements too. They are idempotent (the same state twice changes nothing and creates no alert).

## 4. RPC

### 4.1 Public API of the gateway (`/rpc`)

Called by the browser. `query` endpoints are GET, `command` endpoints are POST. Arguments are validated with Zod and errors come back with a code and a readable English message.

| Endpoint | Type | Access | What it does |
| --- | --- | --- | --- |
| `auth.me` | query | anyone | The signed-in user, or `null` |
| `auth.register` | command | anyone | `{email, name, password}`; signs the user in |
| `auth.login` | command | anyone | `{email, password}`; `INVALID_CREDENTIALS` on failure |
| `auth.logout` | command | anyone | Ends the session |
| `parking.carParks` | query | anyone | Every car park with its live state and outline |
| `parking.trends` | query | anyone | Trend of every car park |
| `parking.recommend` | query | anyone | `{from?, etaMinutes?}`; ranked car parks |
| `watching.watches` | query | signed in | The user's watches |
| `watching.watch` | command | signed in | `{carParkId, kind: free_again \| almost_full}` |
| `watching.unwatch` | command | signed in | `{watchId}` |
| `watching.alerts` | query | signed in | The user's alerts, newest first |
| `watching.unreadCount` | query | signed in | `{unread}` |
| `watching.markRead` | command | signed in | `{alertIds?}`; all when omitted |
| `admin.updateCarPark` | command | admin | `{id, capacity?, closed?, name?}` |
| `admin.history` | query | admin | `{carParkId?, hours?}`; occupancy over time (from the Finder) |
| `admin.simulator` | query | admin | Simulator status |
| `admin.setSimulatorSpeed` | command | admin | `{speed}`; 0 pauses |
| `admin.setSimulatorHour` | command | admin | `{hour}`; jump the simulated clock |
| `system.ping` | query | anyone | Liveness check of the gateway |

Error codes the browser can see: `PERMISSION_DENIED` ("Please sign in first." or "Only administrators can do this."), `INVALID_ARGUMENT` (with per-field messages), `INVALID_CREDENTIALS`, `EMAIL_TAKEN`, `NOT_FOUND`, `SERVICE_UNAVAILABLE`.

### 4.2 Internal APIs of the services

Not exposed outside the Docker network. Every service also serves `GET /health`.

| Service | Endpoint | Type |
| --- | --- | --- |
| Car Park | `carParks.list`, `carParks.get {id}` | query |
| Car Park | `carParks.update {id, capacity?, closed?, name?}` | command |
| Gate Simulator | `simulator.status` | query |
| Gate Simulator | `simulator.setSpeed {speed}`, `simulator.setHour {hour}` | command |
| Finder | `finder.recommend {from?, etaMinutes?}`, `finder.trends`, `finder.history {carParkId?, hours?, bucketMinutes?}` | query |
| Alerts | `watches.list {userId}`, `alerts.list {userId}`, `alerts.unreadCount {userId}` | query |
| Alerts | `watches.add {userId, carParkId, kind}`, `watches.remove {userId, watchId}`, `alerts.markRead {userId, alertIds?}` | command |

The Alerts Service trusts the `userId` it receives, which is why only the gateway may call it: the gateway takes the id from the session.

### 4.3 Live stream (`GET /events`)

Server-Sent Events from the gateway. Event names: `occupancy`, `carpark`, `alert` (the payloads of section 2). A comment line (`: ping`) every 20 seconds keeps the connection open through proxies. The browser reconnects by itself when the stream drops, and the app shows a *Live* / *Reconnecting* indicator.

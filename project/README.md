# PécsiPark

PécsiPark helps students and staff find a car park with free spaces around the **PTE Faculty of Engineering and Information Technology (MIK)** in Pécs. The app shows every nearby car park on a map with its live number of free spaces, whether it is filling up, and the walking time to the faculty. It recommends the best car park and alerts you when a car park you watch has free spaces again. It installs on a phone as a PWA (progressive web app).

The system is made of four TypeScript microservices (Car Park, Gate Simulator, Finder, Alerts) that communicate through RabbitMQ, plus a SvelteKit web app that acts as the client and API gateway. It is built on the [AtomForge](https://atomforge.eu) building blocks.

**Status:** planning. The scope, architecture and plan are in [docs/01-scope-and-plan.md](docs/01-scope-and-plan.md).

## Architecture at a glance

```mermaid
flowchart LR
    pwa["PWA client"] <-- "RPC + SSE" --> web["Web app / Gateway<br/>(SvelteKit)"]
    web <--> mq[("RabbitMQ")]
    gate["Gate Simulator"] --> mq
    mq <--> carpark["Car Park Service"]
    mq <--> finder["Finder Service"]
    mq <--> alerts["Alerts Service"]
    web -. "RPC" .-> carpark
    web -. "RPC" .-> finder
    web -. "RPC" .-> alerts
```

## Timeline

| Week | Goal / Milestone | Verifiable Result |
| --- | --- | --- |
| 1 | Repo, plan and skeleton | This repository, [scope and plan](docs/01-scope-and-plan.md), Kanban board, SvelteKit app from `atom-forge/skeleton`, Docker Compose with Postgres and RabbitMQ |
| 2 | Car Park Service and map | 5 MIK car parks seeded from OpenStreetMap and shown on a Leaflet map |
| 3 | Gate Simulator and live updates | Simulated cars change the free counts live in two browsers at once (SSE) |
| 4 | Finder Service | Trend arrows and a "Find parking" ranking by free spaces, trend and walking time |
| 5 | Sign-in and Alerts Service | Watching a car park, with "free again" and "almost full" alerts arriving live |
| 6 | Admin page | Edit capacity, close or reopen a car park, today's occupancy chart |
| 7 | PWA | Installs on a phone and opens the last-known state offline |
| 8 | Polish, tests and documentation | Tests for the domain rules, end-to-end demo script, final docs and diagrams |
| 9 | Buffer and stretch goals | Another campus, Web Push or an arrival forecast |

The status of each task is tracked on the GitHub Projects Kanban board (Todo → In progress → Done).

## Documentation

- [Scope and plan](docs/01-scope-and-plan.md): goals, scope, tech stack, architecture, data model, map data, weekly plan, risks and demo scenario

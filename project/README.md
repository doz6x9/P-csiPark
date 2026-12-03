# PécsiPark

[![CI](https://github.com/doz6x9/P-csiPark/actions/workflows/ci.yml/badge.svg)](https://github.com/doz6x9/P-csiPark/actions/workflows/ci.yml)

PécsiPark helps students and staff find a car park with free spaces around the **PTE Faculty of Engineering and Information Technology (MIK)** in Pécs. The app shows every nearby car park on a map with its live number of free spaces, whether it is filling up, and the walking time to the faculty. It recommends the best car park and alerts you when a car park you watch has free spaces again. It installs on a phone as a PWA (progressive web app).

The system is made of four TypeScript microservices (Car Park, Gate Simulator, Finder, Alerts) that communicate through RabbitMQ, plus a SvelteKit web app that acts as the client and API gateway. It is built on the [AtomForge](https://atomforge.eu) building blocks.

**Status:** the MVP works end to end: live map, finder, sign-in, watches and alerts, admin page, installable PWA and Docker Compose. See [docs/05-running-and-testing.md](docs/05-running-and-testing.md) to run it.

## Quick start

```sh
cd project
docker compose up --build
```

Docker starts PostgreSQL, RabbitMQ, the four services and the web app, so nothing else needs installing. Then open http://localhost:3000 (admin: `admin@pecsipark.local` / `change-me-please`).

## Results

- 4 microservices (Car Park, Gate Simulator, Finder, Alerts) and a SvelteKit client/gateway, communicating through RabbitMQ events and RPC.
- Real car-park outlines around PTE MIK from OpenStreetMap, with simulated barrier-gate traffic.
- 115 automated tests (unit and integration against Postgres) and a 20-step end-to-end check through the gateway.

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

- [Scope and plan](docs/01-scope-and-plan.md): goals, scope, tech stack, first architecture, map data, weekly plan, risks
- [Architecture](docs/02-architecture.md): the parts, inside a service, the web app and PWA, deployment
- [Communication](docs/03-communication.md): RabbitMQ events, main flows, the public and internal RPC APIs, the live stream
- [Data model](docs/04-data-model.md): one database per service, ER diagram, the car parks
- [Running and testing](docs/05-running-and-testing.md): Docker, development, tests, demo script

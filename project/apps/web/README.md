# PécsiPark web app and API gateway

SvelteKit (Svelte 5) app started from the [atom-forge/skeleton](https://github.com/atom-forge/skeleton) template. It is both:

- **the client**: an installable PWA with the live map, "Find parking", watches and alerts, and the admin page, built with `@atom-forge/ui`;
- **the API gateway**: the only entry point for the browser. It signs users in, exposes a typed RPC API under `/rpc` (`@atom-forge/rpc`) that forwards to the microservices, and streams live events to the browser under `/events` (Server-Sent Events from RabbitMQ).

```sh
bun install                 # in project/
cp .env.example .env        # set DATABASE_URL and the service URLs
bun run db:update           # create the users/sessions tables
bun run dev                 # http://localhost:5173
bun run check               # type check: 0 errors, 0 warnings
bun run test                # gateway tests; set WEB_TEST_DATABASE_URL to also run the users/sessions tests
```

Server code lives in `server/` in Laminar layers: Config → Services (Prisma, service clients, RabbitMQ) → Modules (users, live stream, gateway) → ApiSupport (session, guards) → Api (auth, parking, watching, admin).

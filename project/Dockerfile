# One image for the whole Bun workspace. docker-compose.yml picks the
# service with `target` and the working directory.
FROM mirror.gcr.io/oven/bun:1.4 AS deps
WORKDIR /app
COPY package.json bun.lock bunfig.toml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/service-kit/package.json packages/service-kit/
COPY services/car-park/package.json services/car-park/
COPY services/gate-simulator/package.json services/gate-simulator/
COPY services/finder/package.json services/finder/
COPY services/alerts/package.json services/alerts/
COPY apps/web/package.json apps/web/
RUN bun install --frozen-lockfile --ignore-scripts

FROM deps AS service
COPY . .
COPY docker/start.sh /usr/local/bin/start
# Strip Windows line endings, in case the checkout converted them.
RUN sed -i 's/\r$//' /usr/local/bin/start && chmod +x /usr/local/bin/start
ENV NODE_ENV=production
CMD ["start", "bun", "src/main.ts"]

FROM service AS web
WORKDIR /app/apps/web
RUN bun --bun x svelte-kit sync && bun --bun x vite build
ENV PORT=3000
EXPOSE 3000
CMD ["start", "bun", "build/index.js"]

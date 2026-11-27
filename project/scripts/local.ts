/**
 * Runs the whole PécsiPark system on this computer without Docker, RabbitMQ or an installed PostgreSQL:
 *
 *   bun install
 *   bun run local                 # then open http://localhost:3000
 *
 * - PostgreSQL is an embedded server (the `embedded-postgres` package ships the binaries for Windows, macOS and
 *   Linux). Its files live in project/.local/postgres, so the data survives restarts. `--reset` starts empty.
 * - The four services and the web app run in this one process and share an in-memory event bus instead of RabbitMQ
 *   (RABBITMQ_URL=memory). Everything else is the same code as in Docker.
 * - The web app is built the first time (or with `--build`).
 *
 * Docker Compose remains the reference way to run the system; this is a convenience for a laptop.
 */
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';
import { onShutdown } from '@pecsipark/service-kit';

const root = path.resolve(import.meta.dir, '..');
const args = new Set(process.argv.slice(2));
const dataDir = path.join(root, '.local', 'postgres');
const pgPort = Number(process.env['LOCAL_PG_PORT'] ?? 54329);
const webPort = Number(process.env['PORT'] ?? 3000);
const dbUrl = (name: string) => `postgres://postgres:pecsipark@127.0.0.1:${pgPort}/${name}`;

const step = (text: string) => console.log(`\x1b[36m›\x1b[0m ${text}`);

async function run(cmd: string[], cwd: string, env: Record<string, string> = {}) {
	const proc = Bun.spawn(cmd, { cwd, env: { ...process.env, ...env }, stdout: 'pipe', stderr: 'pipe' });
	const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
	if (code !== 0) {
		console.error(out, err);
		throw new Error(`${cmd.join(' ')} failed in ${path.relative(root, cwd)}`);
	}
}

if (args.has('--reset') && existsSync(dataDir)) {
	step('deleting the local database (--reset)');
	rmSync(dataDir, { recursive: true, force: true });
}

// 1. PostgreSQL
const firstRun = !existsSync(path.join(dataDir, 'PG_VERSION'));
const pg = new EmbeddedPostgres({
	databaseDir: dataDir,
	user: 'postgres',
	password: 'pecsipark',
	port: pgPort,
	persistent: true,
	// Postgres refuses to run as root (only relevant in Linux containers).
	createPostgresUser: process.getuid?.() === 0,
	onLog: () => {},
	onError: (message) => {
		const text = String(message).trim();
		if (text && !/^(LOG|DEBUG)/.test(text)) console.error(text);
	}
});
step(firstRun ? 'creating the embedded PostgreSQL database (first run)' : 'starting the embedded PostgreSQL');
if (firstRun) await pg.initialise();
await pg.start();
onShutdown(async () => {
	await pg.stop();
});

const parts = [
	{ db: 'carpark_db', dir: 'services/car-park' },
	{ db: 'finder_db', dir: 'services/finder' },
	{ db: 'alerts_db', dir: 'services/alerts' },
	{ db: 'web_db', dir: 'apps/web' }
];

const client = pg.getPgClient();
await client.connect();
const existing = new Set((await client.query('SELECT datname FROM pg_database')).rows.map((r: { datname: string }) => r.datname));
await client.end();
for (const { db } of parts) if (!existing.has(db)) await pg.createDatabase(db);

// 2. Schemas
step('updating the database schemas');
await Promise.all(
	parts.map(({ db, dir }) =>
		run([process.execPath, 'x', 'prisma', 'db', 'update', '--no-interactive'], path.join(root, dir), { DATABASE_URL: dbUrl(db) })
	)
);

// 3. Web app build
const webDir = path.join(root, 'apps/web');
if (args.has('--build') || !existsSync(path.join(webDir, 'build/index.js'))) {
	step('building the web app (first run, takes a minute)');
	await run([process.execPath, '--bun', 'x', 'vite', 'build'], webDir);
}

// 4. Services and web app, in this process. Each one reads its configuration from the environment when it is
// imported, so the variables are set right before each import.
process.env['RABBITMQ_URL'] = 'memory';
process.env['NODE_ENV'] ??= 'production';

async function start(name: string, file: string, env: Record<string, string>) {
	Object.assign(process.env, env);
	await import(pathToFileURL(path.join(root, file)).href);
	step(`${name} is running${env['PORT'] ? ` on port ${env['PORT']}` : ''}`);
}

await start('Car Park Service', 'services/car-park/src/main.ts', { PORT: '4001', DATABASE_URL: dbUrl('carpark_db') });
await start('Finder Service', 'services/finder/src/main.ts', { PORT: '4003', DATABASE_URL: dbUrl('finder_db') });
await start('Alerts Service', 'services/alerts/src/main.ts', { PORT: '4004', DATABASE_URL: dbUrl('alerts_db') });
await start('Gate Simulator', 'services/gate-simulator/src/main.ts', { PORT: '4002' });
await start('Web app', 'apps/web/build/index.js', {
	PORT: String(webPort),
	ORIGIN: process.env['ORIGIN'] ?? `http://localhost:${webPort}`,
	DATABASE_URL: dbUrl('web_db'),
	ADMIN_EMAIL: process.env['ADMIN_EMAIL'] ?? 'admin@pecsipark.local',
	ADMIN_PASSWORD: process.env['ADMIN_PASSWORD'] ?? 'change-me-please'
});

console.log(`\nPécsiPark is running: \x1b[1mhttp://localhost:${webPort}\x1b[0m`);
console.log(`Admin: ${process.env['ADMIN_EMAIL']} / ${process.env['ADMIN_PASSWORD']}   ·   Ctrl+C stops everything\n`);

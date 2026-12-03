import { log, onShutdown, RabbitBus, startHttpServer } from '@pecsipark/service-kit';
import { readConfig } from './config';
import { createDb } from './db';
import { createApp } from './app';

const config = readConfig();
const db = createDb(config.databaseUrl);
const bus = await RabbitBus.connect(config.rabbitmqUrl);

const app = createApp({ config, db: () => db, bus, now: () => new Date() });
await app.start();

// Old history is removed once an hour.
const pruneTimer = setInterval(() => app.modules.finder.prune().catch((e) => log.error('prune failed', e)), 3_600_000);

const server = startHttpServer({
	name: 'finder',
	port: config.port,
	rpc: app.rpcHandler,
	health: () => ({ carParks: app.modules.finder.trends().length })
});

onShutdown(async () => {
	clearInterval(pruneTimer);
	server.stop();
	await bus.close();
	await db.close();
});

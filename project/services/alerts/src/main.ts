import { onShutdown, RabbitBus, startHttpServer } from '@pecsipark/service-kit';
import { readConfig } from './config';
import { createDb } from './db';
import { createApp } from './app';

const config = readConfig();
const db = createDb(config.databaseUrl);
const bus = await RabbitBus.connect(config.rabbitmqUrl);

const app = createApp({ config, db: () => db, bus, now: () => new Date() });
await app.start();

const server = startHttpServer({ name: 'alerts', port: config.port, rpc: app.rpcHandler });

onShutdown(async () => {
	server.stop();
	await bus.close();
	await db.close();
});

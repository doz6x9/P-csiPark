import { onShutdown, RabbitBus, startHttpServer } from '@pecsipark/service-kit';
import { readConfig } from './config';
import { createApp } from './app';

const config = readConfig();
const bus = await RabbitBus.connect(config.rabbitmqUrl);
const app = createApp({ config, bus, now: () => new Date(), random: Math.random });
await app.start();

const server = startHttpServer({
	name: 'gate-simulator',
	port: config.port,
	rpc: app.rpcHandler,
	health: () => {
		const { speed, simulatedTime, eventsSent } = app.modules.simulator.status();
		return { speed, simulatedTime, eventsSent };
	}
});

onShutdown(async () => {
	app.modules.simulator.stopTimer();
	server.stop();
	await bus.close();
});

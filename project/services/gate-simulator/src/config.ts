import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvReader } from '@atom-forge/env-reader';

export type Config = {
	port: number;
	rabbitmqUrl: string;
	speed: number;
	startHour: number | null;
	timeZone: string;
	tickMs: number;
};

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readConfig(): Config {
	const env = new EnvReader(serviceRoot);
	const startHour = env.string('SIM_START_HOUR', '');
	const speed = env.float('SIM_SPEED', 1);
	if (speed < 0 || speed > 600) throw new Error('SIM_SPEED must be between 0 and 600');
	return {
		port: env.int('PORT', 4002),
		rabbitmqUrl: env.string('RABBITMQ_URL', 'amqp://guest:guest@127.0.0.1:5672'),
		speed,
		startHour: startHour === '' ? null : Number(startHour),
		timeZone: env.string('SIM_TIMEZONE', 'Europe/Budapest'),
		tickMs: env.int('TICK_MS', 1000)
	};
}

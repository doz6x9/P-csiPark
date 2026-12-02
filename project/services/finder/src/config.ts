import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvReader } from '@atom-forge/env-reader';

export type Config = {
	port: number;
	databaseUrl: string;
	rabbitmqUrl: string;
	sampleIntervalSeconds: number;
	historyDays: number;
};

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readConfig(): Config {
	const env = new EnvReader(serviceRoot);
	return {
		port: env.int('PORT', 4003),
		databaseUrl: env.string('DATABASE_URL'),
		rabbitmqUrl: env.string('RABBITMQ_URL', 'amqp://guest:guest@127.0.0.1:5672'),
		sampleIntervalSeconds: env.int('SAMPLE_INTERVAL_SECONDS', 30),
		historyDays: env.int('HISTORY_DAYS', 7)
	};
}

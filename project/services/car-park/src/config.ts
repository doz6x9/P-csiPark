import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvReader } from '@atom-forge/env-reader';

export type Config = {
	port: number;
	databaseUrl: string;
	rabbitmqUrl: string;
	/** Seed file with the car parks (imported from OpenStreetMap). */
	seedFile: string;
};

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readConfig(): Config {
	const env = new EnvReader(serviceRoot);
	return {
		port: env.int('PORT', 4001),
		databaseUrl: env.string('DATABASE_URL'),
		rabbitmqUrl: env.string('RABBITMQ_URL', 'amqp://guest:guest@127.0.0.1:5672'),
		seedFile: env.string('SEED_FILE', path.join(serviceRoot, 'seed/mik-car-parks.json'))
	};
}

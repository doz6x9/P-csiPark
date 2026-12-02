import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvReader } from '@atom-forge/env-reader';
import { type Config, createApp } from './application';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = new EnvReader(projectRoot);

export const config: Config = {
	database: {
		url: env.string('DATABASE_URL')
	},
	services: {
		carPark: env.string('CAR_PARK_URL', 'http://127.0.0.1:4001'),
		simulator: env.string('GATE_SIMULATOR_URL', 'http://127.0.0.1:4002'),
		finder: env.string('FINDER_URL', 'http://127.0.0.1:4003'),
		alerts: env.string('ALERTS_URL', 'http://127.0.0.1:4004')
	},
	rabbitmq: {
		url: env.string('RABBITMQ_URL', 'amqp://guest:guest@127.0.0.1:5672')
	},
	auth: {
		sessionDays: env.int('SESSION_DAYS', 30),
		secureCookies: env.boolean('SECURE_COOKIES', false),
		adminEmail: env.string('ADMIN_EMAIL', ''),
		adminPassword: env.string('ADMIN_PASSWORD', ''),
		adminName: env.string('ADMIN_NAME', 'Administrator')
	}
};

export const app = createApp(config);

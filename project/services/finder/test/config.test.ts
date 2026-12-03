import { afterEach, describe, expect, test } from 'bun:test';
import { readConfig } from '../src/config';

const KEYS = ['PORT', 'DATABASE_URL', 'RABBITMQ_URL', 'SAMPLE_INTERVAL_SECONDS', 'HISTORY_DAYS'];
const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

function setEnv(values: Record<string, string>) {
	for (const key of KEYS) delete process.env[key];
	Object.assign(process.env, values);
}

afterEach(() => {
	for (const key of KEYS) {
		if (saved[key] === undefined) delete process.env[key];
		else process.env[key] = saved[key];
	}
});

describe('Finder config', () => {
	test('needs a database URL', () => {
		setEnv({});
		expect(() => readConfig()).toThrow('DATABASE_URL');
	});

	test('fills in the defaults', () => {
		setEnv({ DATABASE_URL: 'postgres://db/finder' });
		expect(readConfig()).toEqual({
			port: 4003,
			databaseUrl: 'postgres://db/finder',
			rabbitmqUrl: 'amqp://guest:guest@127.0.0.1:5672',
			sampleIntervalSeconds: 30,
			historyDays: 7
		});
	});

	test('reads the sampling settings', () => {
		setEnv({ DATABASE_URL: 'postgres://db/finder', SAMPLE_INTERVAL_SECONDS: '10', HISTORY_DAYS: '3' });
		const config = readConfig();
		expect(config.sampleIntervalSeconds).toBe(10);
		expect(config.historyDays).toBe(3);
	});
});

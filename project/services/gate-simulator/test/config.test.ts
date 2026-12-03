import { afterEach, describe, expect, test } from 'bun:test';
import { readConfig } from '../src/config';

const KEYS = ['PORT', 'RABBITMQ_URL', 'SIM_SPEED', 'SIM_START_HOUR', 'SIM_TIMEZONE', 'TICK_MS'];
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

describe('Gate Simulator config', () => {
	test('has defaults for everything', () => {
		setEnv({});
		expect(readConfig()).toEqual({
			port: 4002,
			rabbitmqUrl: 'amqp://guest:guest@127.0.0.1:5672',
			speed: 1,
			startHour: null,
			timeZone: 'Europe/Budapest',
			tickMs: 1000
		});
	});

	test('reads the speed and the start hour', () => {
		setEnv({ SIM_SPEED: '60', SIM_START_HOUR: '7' });
		const config = readConfig();
		expect(config.speed).toBe(60);
		expect(config.startHour).toBe(7);
	});

	test('rejects a speed out of range', () => {
		setEnv({ SIM_SPEED: '601' });
		expect(() => readConfig()).toThrow('SIM_SPEED must be between 0 and 600');
		setEnv({ SIM_SPEED: '-1' });
		expect(() => readConfig()).toThrow('SIM_SPEED must be between 0 and 600');
	});

	test('rejects a port that is not a number', () => {
		setEnv({ PORT: 'abc' });
		expect(() => readConfig()).toThrow();
	});
});

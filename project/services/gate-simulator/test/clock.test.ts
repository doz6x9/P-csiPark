import { describe, expect, test } from 'bun:test';
import { atLocalHour, localTime, SimClock } from '../src/modules/clock';

describe('localTime', () => {
	test('converts to Budapest time (UTC+1 in winter)', () => {
		const { hour, weekday } = localTime(new Date('2026-12-01T07:30:00Z'), 'Europe/Budapest');
		expect(hour).toBe(8.5);
		expect(weekday).toBe(2); // Tuesday
	});
});

describe('SimClock', () => {
	test('runs faster than real time', () => {
		let real = 0;
		const clock = new SimClock(() => new Date(real), 10, new Date(0));
		real = 1000;
		expect(clock.now().getTime()).toBe(10_000);
	});

	test('changing the speed keeps the simulated time continuous', () => {
		let real = 0;
		const clock = new SimClock(() => new Date(real), 10, new Date(0));
		real = 1000;
		clock.setSpeed(1);
		expect(clock.now().getTime()).toBe(10_000);
		real = 2000;
		expect(clock.now().getTime()).toBe(11_000);
	});

	test('speed 0 pauses the clock', () => {
		let real = 0;
		const clock = new SimClock(() => new Date(real), 0, new Date(5000));
		real = 60_000;
		expect(clock.now().getTime()).toBe(5000);
	});
});

describe('atLocalHour', () => {
	test('moves to the given local hour of the same day', () => {
		const at = atLocalHour(new Date('2026-12-01T12:00:00Z'), 7.5, 'Europe/Budapest');
		expect(localTime(at, 'Europe/Budapest').hour).toBeCloseTo(7.5, 5);
	});
});

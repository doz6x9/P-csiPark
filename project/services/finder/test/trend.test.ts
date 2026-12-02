import { describe, expect, test } from 'bun:test';
import { computeTrend, projectFree } from '../src/modules/trend';

const t = (minute: number) => new Date(Date.UTC(2026, 11, 1, 8, minute));

describe('computeTrend', () => {
	test('is steady without history', () => {
		expect(computeTrend([], { free: 10, at: t(15) }, 40)).toEqual({ direction: 'steady', freePerHour: 0 });
	});

	test('detects a car park that is filling up', () => {
		const trend = computeTrend([{ free: 30, at: t(0) }, { free: 24, at: t(5) }], { free: 15, at: t(15) }, 40);
		expect(trend.direction).toBe('filling');
		expect(trend.freePerHour).toBe(-60);
	});

	test('detects a car park that is emptying', () => {
		const trend = computeTrend([{ free: 5, at: t(5) }], { free: 15, at: t(15) }, 40);
		expect(trend.direction).toBe('emptying');
		expect(trend.freePerHour).toBe(60);
	});

	test('ignores small wobbles', () => {
		expect(computeTrend([{ free: 20, at: t(5) }], { free: 19, at: t(15) }, 40).direction).toBe('steady');
	});

	test('ignores samples older than 15 minutes', () => {
		expect(computeTrend([{ free: 40, at: t(0) }], { free: 10, at: t(20) }, 40).direction).toBe('steady');
	});

	test('needs a few minutes of history', () => {
		expect(computeTrend([{ free: 30, at: t(14) }], { free: 10, at: t(15) }, 40).direction).toBe('steady');
	});
});

describe('projectFree', () => {
	test('follows the trend and stays in range', () => {
		const filling = { direction: 'filling' as const, freePerHour: -60 };
		expect(projectFree(20, 40, filling, 10)).toBe(10);
		expect(projectFree(5, 40, filling, 30)).toBe(0);
		expect(projectFree(35, 40, { direction: 'emptying', freePerHour: 60 }, 30)).toBe(40);
	});
});

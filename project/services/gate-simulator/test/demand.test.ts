import { describe, expect, test } from 'bun:test';
import { attractiveness, demandShare, interpolate } from '../src/modules/demand';

describe('demandShare', () => {
	test('the campus is nearly empty at night', () => {
		expect(demandShare(3, 2)).toBeLessThan(0.1);
	});

	test('the morning lectures fill it up', () => {
		expect(demandShare(10, 2)).toBeGreaterThan(0.9);
	});

	test('rises during the morning rush', () => {
		expect(demandShare(7, 2)).toBeLessThan(demandShare(7.5, 2));
		expect(demandShare(7.5, 2)).toBeLessThan(demandShare(8.5, 2));
	});

	test('weekends are quiet', () => {
		expect(demandShare(10, 6)).toBeLessThan(0.3);
		expect(demandShare(10, 0)).toBeLessThan(0.3);
	});
});

describe('interpolate', () => {
	test('returns the curve points and the values between them', () => {
		const curve: [number, number][] = [
			[0, 0],
			[10, 1]
		];
		expect(interpolate(curve, 0)).toBe(0);
		expect(interpolate(curve, 5)).toBe(0.5);
		expect(interpolate(curve, 10)).toBe(1);
	});
});

describe('attractiveness', () => {
	test('the car park next to the building is preferred over one further away', () => {
		const main = attractiveness({ lat: 46.0806195, lon: 18.2106965 });
		const jurisics = attractiveness({ lat: 46.0818556, lon: 18.2102118 });
		expect(main).toBeGreaterThan(jurisics);
	});

	test('stays between 0.8 and 1.05', () => {
		expect(attractiveness({ lat: 46.2, lon: 18.5 })).toBe(0.8);
		expect(attractiveness({ lat: 46.08035, lon: 18.21281 })).toBe(1.05);
	});
});

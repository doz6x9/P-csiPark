import { describe, expect, test } from 'bun:test';
import { distanceMeters, MIK_MAIN_BUILDING, walkingMinutes } from '../src';

describe('distanceMeters', () => {
	test('is zero for the same point', () => {
		expect(distanceMeters(MIK_MAIN_BUILDING, MIK_MAIN_BUILDING)).toBe(0);
	});

	test('one hundredth of a degree of latitude is about 1.1 km', () => {
		const d = distanceMeters({ lat: 46.08, lon: 18.21 }, { lat: 46.09, lon: 18.21 });
		expect(d).toBeGreaterThan(1100);
		expect(d).toBeLessThan(1125);
	});

	test('is symmetric', () => {
		const a = { lat: 46.0806, lon: 18.2107 };
		expect(distanceMeters(a, MIK_MAIN_BUILDING)).toBeCloseTo(distanceMeters(MIK_MAIN_BUILDING, a), 6);
	});
});

describe('walkingMinutes', () => {
	test('the MIK Main car park is a short walk from the building', () => {
		expect(walkingMinutes({ lat: 46.0806195, lon: 18.2106965 }, MIK_MAIN_BUILDING)).toBeLessThanOrEqual(3);
	});

	test('is at least one minute', () => {
		expect(walkingMinutes(MIK_MAIN_BUILDING, MIK_MAIN_BUILDING)).toBe(1);
	});

	test('the city centre (Széchenyi tér) is a long walk', () => {
		expect(walkingMinutes({ lat: 46.0762, lon: 18.2282 }, MIK_MAIN_BUILDING)).toBeGreaterThan(15);
	});
});

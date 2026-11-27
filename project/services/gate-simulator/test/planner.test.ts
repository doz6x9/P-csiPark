import { describe, expect, test } from 'bun:test';
import { planTick, seededRandom, type SimCarPark } from '../src/modules/planner';

const park = (over: Partial<SimCarPark> = {}): SimCarPark => ({
	id: 'p',
	capacity: 40,
	occupied: 0,
	closed: false,
	attractiveness: 1,
	...over
});

function simulate(cp: SimCarPark, demand: number, minutes: number, seed = 1) {
	const random = seededRandom(seed);
	for (let i = 0; i < minutes; i++) {
		for (const move of planTick([cp], demand, 60, random)) cp.occupied += move.kind === 'entered' ? 1 : -1;
		expect(cp.occupied).toBeGreaterThanOrEqual(0);
		expect(cp.occupied).toBeLessThanOrEqual(cp.capacity);
	}
	return cp.occupied;
}

describe('planTick', () => {
	test('an empty car park fills towards the morning demand', () => {
		expect(simulate(park(), 0.9, 60)).toBeGreaterThanOrEqual(32);
	});

	test('a full car park empties in the evening', () => {
		expect(simulate(park({ occupied: 40 }), 0.05, 90)).toBeLessThanOrEqual(6);
	});

	test('never overfills, even at maximum demand', () => {
		expect(simulate(park({ attractiveness: 1.05 }), 1, 120)).toBeLessThanOrEqual(40);
	});

	test('a closed car park gets no entries and empties', () => {
		const random = seededRandom(7);
		const cp = park({ occupied: 20, closed: true });
		const moves = planTick([cp], 0.95, 600, random);
		expect(moves.every((m) => m.kind === 'exited')).toBe(true);
		expect(moves.length).toBeGreaterThan(0);
	});

	test('plans nothing for zero elapsed time', () => {
		expect(planTick([park({ occupied: 10 })], 0.9, 0, seededRandom(3))).toEqual([]);
	});

	test('the seeded generator is repeatable', () => {
		const a = seededRandom(42);
		const b = seededRandom(42);
		expect([a(), a(), a()]).toEqual([b(), b(), b()]);
	});
});

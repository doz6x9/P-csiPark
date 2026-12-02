import { describe, expect, test } from 'bun:test';
import { MIK_MAIN_BUILDING } from '@pecsipark/contracts';
import { type Candidate, rankCarParks } from '../src/modules/ranking';

const steady = { direction: 'steady' as const, freePerHour: 0 };
const near = { lat: 46.0806195, lon: 18.2106965 }; // MIK Main
const far = { lat: 46.0818556, lon: 18.2102118 }; // Jurisics utca

const cp = (id: string, over: Partial<Candidate> = {}): Candidate => ({
	id,
	name: id,
	...near,
	capacity: 40,
	occupied: 20,
	closed: false,
	trend: steady,
	...over
});

describe('rankCarParks', () => {
	test('prefers more free spaces at the same distance', () => {
		const ranked = rankCarParks([cp('a', { occupied: 35 }), cp('b', { occupied: 10 })], MIK_MAIN_BUILDING);
		expect(ranked.map((r) => r.id)).toEqual(['b', 'a']);
	});

	test('a much closer car park can beat one with slightly more space', () => {
		const ranked = rankCarParks(
			[cp('far', { ...far, occupied: 18 }), cp('near', { occupied: 20 })],
			MIK_MAIN_BUILDING
		);
		expect(ranked[0]!.id).toBe('near');
	});

	test('full and closed car parks come last', () => {
		const ranked = rankCarParks(
			[cp('full', { occupied: 40 }), cp('closed', { closed: true, occupied: 0 }), cp('ok', { ...far, occupied: 39 })],
			MIK_MAIN_BUILDING
		);
		expect(ranked[0]!.id).toBe('ok');
		expect(ranked.slice(1).map((r) => r.status).sort()).toEqual(['closed', 'full']);
	});

	test('warns when a filling car park will be full on arrival', () => {
		const [rec] = rankCarParks([cp('a', { occupied: 36, trend: { direction: 'filling', freePerHour: -60 } })], MIK_MAIN_BUILDING, 10);
		expect(rec!.free).toBe(4);
		expect(rec!.expectedFreeOnArrival).toBe(0);
		expect(rec!.likelyFullOnArrival).toBe(true);
		expect(rec!.reason).toContain('filling fast');
	});

	test('explains the choice', () => {
		const [rec] = rankCarParks([cp('a')], MIK_MAIN_BUILDING);
		expect(rec!.reason).toMatch(/^20 free · \d+ min walk$/);
	});
});

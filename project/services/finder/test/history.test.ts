import { describe, expect, test } from 'bun:test';
import { bucketSamples } from '../src/modules/history';

describe('bucketSamples', () => {
	test('averages the samples of each bucket in time order', () => {
		const at = (m: number) => new Date(Date.UTC(2026, 11, 1, 8, m));
		const points = bucketSamples(
			[
				{ at: at(12), free: 10, occupied: 30, capacity: 40 },
				{ at: at(1), free: 30, occupied: 10, capacity: 40 },
				{ at: at(4), free: 20, occupied: 20, capacity: 40 }
			],
			10
		);
		expect(points).toEqual([
			{ at: '2026-12-01T08:00:00.000Z', free: 25, occupied: 15, capacity: 40 },
			{ at: '2026-12-01T08:10:00.000Z', free: 10, occupied: 30, capacity: 40 }
		]);
	});
});

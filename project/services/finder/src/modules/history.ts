export type HistoryPoint = { at: string; free: number; occupied: number; capacity: number };

/** Averages samples into fixed buckets (for example 10 minutes), so a chart gets a manageable number of points. */
export function bucketSamples(
	samples: { at: Date; free: number; occupied: number; capacity: number }[],
	bucketMinutes: number
): HistoryPoint[] {
	const size = bucketMinutes * 60_000;
	const buckets = new Map<number, { free: number; occupied: number; capacity: number; n: number }>();
	for (const s of samples) {
		const key = Math.floor(s.at.getTime() / size) * size;
		const b = buckets.get(key) ?? { free: 0, occupied: 0, capacity: 0, n: 0 };
		b.free += s.free;
		b.occupied += s.occupied;
		b.capacity += s.capacity;
		b.n++;
		buckets.set(key, b);
	}
	return [...buckets.entries()]
		.sort(([a], [b]) => a - b)
		.map(([key, b]) => ({
			at: new Date(key).toISOString(),
			free: Math.round(b.free / b.n),
			occupied: Math.round(b.occupied / b.n),
			capacity: Math.round(b.capacity / b.n)
		}));
}

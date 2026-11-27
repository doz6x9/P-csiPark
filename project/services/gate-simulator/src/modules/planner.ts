export type SimCarPark = {
	id: string;
	capacity: number;
	occupied: number;
	closed: boolean;
	/** 0.8–1.05: how much drivers prefer this car park. */
	attractiveness: number;
};

export type GateMove = { carParkId: string; kind: 'entered' | 'exited' };

/** Share of the gap to the target that is closed per simulated minute. */
const PULL_PER_MINUTE = 0.12;
/** Background churn: cars that leave and are replaced, per occupied space per simulated minute. */
const CHURN_PER_MINUTE = 0.004;

/** Draws a whole number of events with the given expected value (fraction kept by chance). */
function draw(expected: number, random: () => number): number {
	const whole = Math.floor(expected);
	return whole + (random() < expected - whole ? 1 : 0);
}

/**
 * Plans the gate events of one tick. Each car park moves towards its target occupancy (demand × attractiveness ×
 * capacity), plus some random churn in both directions. Closed car parks only empty. Never plans more entries than
 * free spaces or more exits than parked cars.
 */
export function planTick(
	carParks: SimCarPark[],
	demand: number,
	simulatedSeconds: number,
	random: () => number
): GateMove[] {
	const minutes = simulatedSeconds / 60;
	const moves: GateMove[] = [];

	for (const cp of carParks) {
		const target = cp.closed ? 0 : Math.round(Math.min(1, demand * cp.attractiveness) * cp.capacity);
		const gap = target - cp.occupied;
		const pull = draw(Math.abs(gap) * Math.min(1, PULL_PER_MINUTE * minutes), random);
		const churn = cp.closed ? 0 : draw(cp.occupied * CHURN_PER_MINUTE * minutes, random);

		let entries = (gap > 0 ? pull : 0) + churn;
		let exits = (gap < 0 ? pull : 0) + churn;
		exits = Math.min(exits, cp.occupied);
		entries = Math.min(entries, cp.capacity - cp.occupied + exits);
		if (cp.closed) entries = 0;

		// Interleave exits first, so a full car park can take the replacement cars of the churn.
		for (let i = 0; i < exits; i++) moves.push({ carParkId: cp.id, kind: 'exited' });
		for (let i = 0; i < entries; i++) moves.push({ carParkId: cp.id, kind: 'entered' });
	}
	return moves;
}

/** A small seeded random generator (mulberry32), so the tests are repeatable. */
export function seededRandom(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

import { type CarParkStatus, type LatLon, statusFor, walkingMinutes } from '@pecsipark/contracts';
import { projectFree, type Trend } from './trend';

export type Candidate = {
	id: string;
	name: string;
	lat: number;
	lon: number;
	capacity: number;
	occupied: number;
	closed: boolean;
	trend: Trend;
};

export type Recommendation = {
	id: string;
	name: string;
	free: number;
	capacity: number;
	status: CarParkStatus;
	trend: Trend;
	walkingMinutes: number;
	/** Free spaces expected when the driver arrives. */
	expectedFreeOnArrival: number;
	likelyFullOnArrival: boolean;
	score: number;
	reason: string;
};

/**
 * Ranks the car parks for a driver who starts walking from `from` and arrives in `etaMinutes`. The score rewards
 * free spaces expected on arrival (up to 20 count fully) and their share, and costs 3 points per minute of walking.
 * Car parks that are closed or expected to be full come last.
 */
export function rankCarParks(candidates: Candidate[], from: LatLon, etaMinutes = 0): Recommendation[] {
	const ranked = candidates.map((c): Recommendation => {
		const free = Math.max(0, c.capacity - c.occupied);
		const expected = c.closed ? 0 : projectFree(free, c.capacity, c.trend, etaMinutes);
		const walk = walkingMinutes({ lat: c.lat, lon: c.lon }, from);
		const usable = !c.closed && expected > 0;
		const score = usable
			? Math.round(Math.min(expected, 20) * 2 + (expected / Math.max(1, c.capacity)) * 20 - walk * 3)
			: -1000 - walk;
		return {
			id: c.id,
			name: c.name,
			free,
			capacity: c.capacity,
			status: statusFor(c.capacity, c.occupied, c.closed),
			trend: c.trend,
			walkingMinutes: walk,
			expectedFreeOnArrival: expected,
			likelyFullOnArrival: !c.closed && free > 0 && expected === 0,
			score,
			reason: explain(c.closed, free, expected, walk, c.trend)
		};
	});
	return ranked.sort((a, b) => b.score - a.score || a.walkingMinutes - b.walkingMinutes);
}

function explain(closed: boolean, free: number, expected: number, walk: number, trend: Trend): string {
	const walkText = `${walk} min walk`;
	if (closed) return 'Closed';
	if (free === 0) return `Full · ${walkText}`;
	if (expected === 0) return `${free} free now, but filling fast · ${walkText}`;
	const trendText = trend.direction === 'filling' ? ', filling up' : trend.direction === 'emptying' ? ', emptying' : '';
	return `${expected} free${trendText} · ${walkText}`;
}

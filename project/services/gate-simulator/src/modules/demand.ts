import { distanceMeters, type LatLon, MIK_MAIN_BUILDING } from '@pecsipark/contracts';

/**
 * How full the campus car parks are at a given time of day, as a share of capacity. Points are [hour, share]; values
 * in between are interpolated linearly. Lectures start at 8:00, so the car parks fill up quickly from 7:00.
 */
const WEEKDAY_CURVE: [number, number][] = [
	[0, 0.04],
	[6, 0.06],
	[7, 0.35],
	[8, 0.85],
	[9, 0.97],
	[12, 0.95],
	[13, 0.8],
	[14, 0.9],
	[16, 0.6],
	[18, 0.25],
	[20, 0.08],
	[24, 0.04]
];

/** At the weekend only a few cars come (library, events). */
const WEEKEND_FACTOR = 0.25;

export function interpolate(curve: [number, number][], hour: number): number {
	for (let i = 1; i < curve.length; i++) {
		const [h1, v1] = curve[i]!;
		const [h0, v0] = curve[i - 1]!;
		if (hour <= h1) return v0 + ((v1 - v0) * (hour - h0)) / (h1 - h0);
	}
	return curve[curve.length - 1]![1];
}

/** The target occupancy share at a local hour (0–24, fractional) and weekday (0 = Sunday). */
export function demandShare(hour: number, weekday: number): number {
	const base = interpolate(WEEKDAY_CURVE, hour);
	return weekday === 0 || weekday === 6 ? base * WEEKEND_FACTOR : base;
}

/**
 * Car parks closer to the faculty fill up first: 1.05 next to the building, falling to 0.8 at about 400 m.
 */
export function attractiveness(location: LatLon): number {
	const meters = distanceMeters(location, MIK_MAIN_BUILDING);
	return Math.min(1.05, Math.max(0.8, 1.1 - meters / 1600));
}

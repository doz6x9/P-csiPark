export type TrendDirection = 'filling' | 'emptying' | 'steady';

export type Trend = {
	direction: TrendDirection;
	/** Change of free spaces per hour (negative while filling up). */
	freePerHour: number;
};

export type Sample = { free: number; at: Date };

/** The trend looks this far back. */
export const TREND_WINDOW_MINUTES = 15;
/** It needs at least this much history to say anything. */
const MIN_SPAN_MINUTES = 3;

/**
 * Works out whether a car park is filling up or emptying, by comparing the current free spaces with the oldest sample
 * of the last 15 minutes. Small wobbles (one or two cars, or under 5% of the capacity) count as steady.
 */
export function computeTrend(samples: Sample[], current: Sample, capacity: number): Trend {
	const since = current.at.getTime() - TREND_WINDOW_MINUTES * 60_000;
	const window = samples.filter((s) => s.at.getTime() >= since && s.at.getTime() < current.at.getTime());
	const oldest = window.reduce<Sample | null>((acc, s) => (!acc || s.at < acc.at ? s : acc), null);
	if (!oldest) return { direction: 'steady', freePerHour: 0 };

	const minutes = (current.at.getTime() - oldest.at.getTime()) / 60_000;
	if (minutes < MIN_SPAN_MINUTES) return { direction: 'steady', freePerHour: 0 };

	const delta = current.free - oldest.free;
	const freePerHour = Math.round((delta / minutes) * 60);
	const threshold = Math.max(2, capacity * 0.05);
	if (Math.abs(delta) < threshold) return { direction: 'steady', freePerHour };
	return { direction: delta < 0 ? 'filling' : 'emptying', freePerHour };
}

/** Free spaces expected after `minutes`, following the trend (never below 0 or above the capacity). */
export function projectFree(free: number, capacity: number, trend: Trend, minutes: number): number {
	const projected = Math.round(free + (trend.freePerHour * minutes) / 60);
	return Math.min(capacity, Math.max(0, projected));
}

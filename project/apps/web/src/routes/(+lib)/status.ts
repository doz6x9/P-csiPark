import type { CarParkStatus } from '@pecsipark/contracts';

export type TrendDirection = 'filling' | 'emptying' | 'steady';
export type Trend = { direction: TrendDirection; freePerHour: number };

/** Map colours of the four statuses (the map needs real colours, not theme tokens). */
export const statusColor: Record<CarParkStatus, string> = {
	available: '#16a34a',
	filling_up: '#f59e0b',
	full: '#dc2626',
	closed: '#6b7280'
};

/** AtomForge Chip colour of each status. */
export const statusChip: Record<CarParkStatus, 'green' | 'yellow' | 'red' | 'base'> = {
	available: 'green',
	filling_up: 'yellow',
	full: 'red',
	closed: 'base'
};

export const statusText: Record<CarParkStatus, string> = {
	available: 'Available',
	filling_up: 'Filling up',
	full: 'Full',
	closed: 'Closed'
};

export function trendText(trend: Trend | undefined): string {
	if (!trend || trend.direction === 'steady') return 'Steady';
	const perHour = Math.abs(trend.freePerHour);
	return trend.direction === 'filling' ? `Filling up (−${perHour}/h)` : `Emptying (+${perHour}/h)`;
}

/** "just now", "5 min ago", "2 h ago". */
export function ago(iso: string | null, now = Date.now()): string {
	if (!iso) return 'never';
	const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
	if (seconds < 30) return 'just now';
	if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min ago`;
	if (seconds < 86_400) return `${Math.round(seconds / 3600)} h ago`;
	return `${Math.round(seconds / 86_400)} d ago`;
}

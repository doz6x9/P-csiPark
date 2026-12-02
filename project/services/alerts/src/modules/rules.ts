import type { AlertKind, CarParkStatus } from '@pecsipark/contracts';

export type WatchKind = 'free_again' | 'almost_full';
export const WATCH_KINDS: WatchKind[] = ['free_again', 'almost_full'];

/**
 * Which alert a status change triggers, if any. The first status seen after a start-up has no previous value and
 * triggers nothing, so a restart never floods users with alerts.
 *
 * - full → available / filling up: "free again" (for free_again watchers)
 * - available → filling up / full: "almost full" (for almost_full watchers)
 * - anything → closed, closed → anything: "closed" / "reopened" (for every watcher of the car park)
 */
export function alertForTransition(prev: CarParkStatus | undefined, next: CarParkStatus): AlertKind | null {
	if (prev === undefined || prev === next) return null;
	if (next === 'closed') return 'closed';
	if (prev === 'closed') return 'reopened';
	if (prev === 'full') return 'free_again';
	if (prev === 'available' && (next === 'filling_up' || next === 'full')) return 'almost_full';
	return null;
}

/** Which watches receive an alert of this kind. Closing and reopening concern everyone who watches the car park. */
export function watchKindsFor(alert: AlertKind): WatchKind[] {
	if (alert === 'closed' || alert === 'reopened') return WATCH_KINDS;
	return [alert];
}

export function alertText(alert: AlertKind, name: string, free: number): string {
	switch (alert) {
		case 'free_again':
			return `${name} has free spaces again (${free} free).`;
		case 'almost_full':
			return `${name} is almost full: only ${free} ${free === 1 ? 'space' : 'spaces'} left.`;
		case 'closed':
			return `${name} has been closed.`;
		case 'reopened':
			return `${name} is open again (${free} free).`;
	}
}

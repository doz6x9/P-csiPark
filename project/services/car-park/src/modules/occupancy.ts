export type GateKind = 'entered' | 'exited';

export type OccupancyState = {
	capacity: number;
	occupied: number;
	closed: boolean;
};

/**
 * Applies one gate event to a car park's counter. Impossible events are ignored instead of pushing the counter out of
 * range: a car "entering" a full or closed car park, or "leaving" an empty one (a missed or doubled sensor pulse).
 * Returns the new occupied count, or null when nothing changed.
 */
export function applyGateEvent(state: OccupancyState, kind: GateKind): number | null {
	if (kind === 'entered') {
		if (state.closed || state.occupied >= state.capacity) return null;
		return state.occupied + 1;
	}
	if (state.occupied <= 0) return null;
	return state.occupied - 1;
}

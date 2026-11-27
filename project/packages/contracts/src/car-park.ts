import { z } from 'zod';

export const carParkStatusSchema = z.enum(['available', 'filling_up', 'full', 'closed']);
export type CarParkStatus = z.infer<typeof carParkStatusSchema>;

/** Below this share of free spaces a car park counts as "filling up" (amber on the map). */
export const FILLING_UP_RATIO = 0.25;

/** Free spaces of a car park; never negative, even when the counter overshoots. */
export function freeSpaces(capacity: number, occupied: number): number {
	return Math.max(0, capacity - occupied);
}

/** The colour-coded status shown on the map. */
export function statusFor(capacity: number, occupied: number, closed: boolean): CarParkStatus {
	if (closed) return 'closed';
	const free = freeSpaces(capacity, occupied);
	if (free === 0) return 'full';
	if (capacity > 0 && free / capacity < FILLING_UP_RATIO) return 'filling_up';
	return 'available';
}

export const statusLabels: Record<CarParkStatus, string> = {
	available: 'Available',
	filling_up: 'Filling up',
	full: 'Full',
	closed: 'Closed'
};

/** A car park as the services and the client describe it. */
export type CarParkView = {
	id: string;
	name: string;
	description: string;
	osmWayId: string | null;
	lat: number;
	lon: number;
	outline: [number, number][];
	capacity: number;
	occupied: number;
	free: number;
	closed: boolean;
	status: CarParkStatus;
	updatedAt: string;
};

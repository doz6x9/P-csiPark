import { z } from 'zod';
import { carParkStatusSchema } from './car-park';

/** The single RabbitMQ topic exchange every service publishes to. */
export const EXCHANGE = 'pecsipark.events';

const isoDate = z.iso.datetime();

export const gateEventSchema = z.object({
	carParkId: z.string().min(1),
	at: isoDate
});

export const occupancyUpdatedSchema = z.object({
	carParkId: z.string().min(1),
	occupied: z.number().int().nonnegative(),
	capacity: z.number().int().nonnegative(),
	free: z.number().int().nonnegative(),
	closed: z.boolean(),
	status: carParkStatusSchema,
	at: isoDate
});

export const carParkChangedSchema = z.object({
	carParkId: z.string().min(1),
	name: z.string(),
	lat: z.number(),
	lon: z.number(),
	capacity: z.number().int().nonnegative(),
	closed: z.boolean(),
	at: isoDate
});

export const alertKindSchema = z.enum(['free_again', 'almost_full', 'closed', 'reopened']);

export const alertCreatedSchema = z.object({
	alertId: z.string().min(1),
	userId: z.string().min(1),
	carParkId: z.string().min(1),
	kind: alertKindSchema,
	text: z.string(),
	at: isoDate
});

/** A consumer that just started asks the Car Park Service to announce every car park again. */
export const syncRequestedSchema = z.object({
	service: z.string().min(1),
	at: isoDate
});

/** Every event that travels through the broker, keyed by its routing key. */
export const eventSchemas = {
	'gate.entered': gateEventSchema,
	'gate.exited': gateEventSchema,
	'occupancy.updated': occupancyUpdatedSchema,
	'carpark.changed': carParkChangedSchema,
	'alert.created': alertCreatedSchema,
	'sync.requested': syncRequestedSchema
} as const;

export type EventName = keyof typeof eventSchemas;
export type EventPayload<N extends EventName> = z.infer<(typeof eventSchemas)[N]>;

export type GateEvent = z.infer<typeof gateEventSchema>;
export type OccupancyUpdated = z.infer<typeof occupancyUpdatedSchema>;
export type CarParkChanged = z.infer<typeof carParkChangedSchema>;
export type AlertKind = z.infer<typeof alertKindSchema>;
export type AlertCreated = z.infer<typeof alertCreatedSchema>;
export type SyncRequested = z.infer<typeof syncRequestedSchema>;

export function isEventName(name: string): name is EventName {
	return Object.hasOwn(eventSchemas, name);
}

/** Validates a payload against its event's schema; throws a ZodError when it does not match. */
export function parseEvent<N extends EventName>(name: N, payload: unknown): EventPayload<N> {
	return eventSchemas[name].parse(payload) as EventPayload<N>;
}

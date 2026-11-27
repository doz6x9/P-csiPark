import { internal } from '@atom-forge/laminar';
import { type CarParkView, freeSpaces, statusFor } from '@pecsipark/contracts';
import { log } from '@pecsipark/service-kit';
import { z } from 'zod';
import { defineModule } from '../layers';
import { applyGateEvent, type GateKind } from './occupancy';

const seedSchema = z.object({
	carParks: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			description: z.string(),
			osmWayId: z.string().nullable(),
			lat: z.number(),
			lon: z.number(),
			capacity: z.number().int().positive(),
			outline: z.array(z.tuple([z.number(), z.number()]))
		})
	)
});

type Row = {
	id: string;
	name: string;
	description: string;
	osmWayId: string | null;
	lat: number;
	lon: number;
	outline: string;
	capacity: number;
	occupied: number;
	closed: boolean;
	updatedAt: Date;
};

export class CarParkNotFound extends Error {
	constructor(id: string) {
		super(`Car park "${id}" does not exist`);
	}
}

export const carParksModule = defineModule(({ db, bus, now, config }) => {
	/** The authoritative state, loaded from the database at start-up and written through on every change. */
	const cache = new Map<string, Row>();
	/** Gate events are applied one at a time, so two concurrent messages can never read the same old count. */
	let queue: Promise<unknown> = Promise.resolve();
	const serialize = <T>(task: () => Promise<T>): Promise<T> => {
		const next = queue.then(task, task);
		queue = next.catch(() => {});
		return next;
	};

	function toView(row: Row): CarParkView {
		return {
			id: row.id,
			name: row.name,
			description: row.description,
			osmWayId: row.osmWayId,
			lat: row.lat,
			lon: row.lon,
			outline: JSON.parse(row.outline) as [number, number][],
			capacity: row.capacity,
			occupied: row.occupied,
			free: freeSpaces(row.capacity, row.occupied),
			closed: row.closed,
			status: statusFor(row.capacity, row.occupied, row.closed),
			updatedAt: row.updatedAt.toISOString()
		};
	}

	async function publishOccupancy(row: Row) {
		await bus.publish('occupancy.updated', {
			carParkId: row.id,
			occupied: row.occupied,
			capacity: row.capacity,
			free: freeSpaces(row.capacity, row.occupied),
			closed: row.closed,
			status: statusFor(row.capacity, row.occupied, row.closed),
			at: now().toISOString()
		});
	}

	async function publishChanged(row: Row) {
		await bus.publish('carpark.changed', {
			carParkId: row.id,
			name: row.name,
			lat: row.lat,
			lon: row.lon,
			capacity: row.capacity,
			closed: row.closed,
			at: now().toISOString()
		});
	}

	/** Inserts the car parks of the seed file that are not in the database yet (existing ones keep their edits). */
	async function seed(file = config.seedFile) {
		const data = seedSchema.parse(await Bun.file(file).json());
		let added = 0;
		for (const cp of data.carParks) {
			const existing = await db().orm.public.CarPark.where({ id: cp.id }).first();
			if (existing) continue;
			await db().orm.public.CarPark.create({
				id: cp.id,
				name: cp.name,
				description: cp.description,
				osmWayId: cp.osmWayId,
				lat: cp.lat,
				lon: cp.lon,
				outline: JSON.stringify(cp.outline),
				capacity: cp.capacity
			});
			added++;
		}
		if (added) log.info(`seeded ${added} car parks`);
	}

	async function load() {
		cache.clear();
		for (const row of await db().orm.public.CarPark.all()) cache.set(row.id, row as Row);
	}

	/** Announces the current state of every car park, so consumers that start later can build their read models. */
	async function announceAll() {
		for (const row of cache.values()) {
			await publishChanged(row);
			await publishOccupancy(row);
		}
	}

	function list(): CarParkView[] {
		return [...cache.values()].sort((a, b) => a.name.localeCompare(b.name)).map(toView);
	}

	function get(id: string): CarParkView {
		const row = cache.get(id);
		if (!row) throw new CarParkNotFound(id);
		return toView(row);
	}

	function handleGate(carParkId: string, kind: GateKind) {
		return serialize(async () => {
			const row = cache.get(carParkId);
			if (!row) {
				log.warn(`gate event for unknown car park ${carParkId}`);
				return false;
			}
			const occupied = applyGateEvent(row, kind);
			if (occupied === null) return false;
			const updated = await db().orm.public.CarPark.where({ id: carParkId }).update({ occupied });
			const next = { ...row, ...(updated as Partial<Row>), occupied } as Row;
			cache.set(carParkId, next);
			await publishOccupancy(next);
			return true;
		});
	}

	function update(id: string, changes: { capacity?: number; closed?: boolean; name?: string }) {
		return serialize(async () => {
			const row = cache.get(id);
			if (!row) throw new CarParkNotFound(id);
			const patch: Partial<Pick<Row, 'capacity' | 'closed' | 'name'>> = {};
			if (changes.capacity !== undefined) patch.capacity = changes.capacity;
			if (changes.closed !== undefined) patch.closed = changes.closed;
			if (changes.name !== undefined) patch.name = changes.name;
			if (Object.keys(patch).length === 0) return toView(row);
			const updated = await db().orm.public.CarPark.where({ id }).update(patch);
			const next = { ...row, ...(updated as Partial<Row>), ...patch } as Row;
			cache.set(id, next);
			await publishChanged(next);
			await publishOccupancy(next);
			return toView(next);
		});
	}

	return {
		seed,
		load,
		announceAll,
		list,
		get,
		handleGate,
		update,
		toView: internal(toView)
	};
});

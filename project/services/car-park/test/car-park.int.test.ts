import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import path from 'node:path';
import { createClient } from '@atom-forge/rpc';
import { MemoryBus } from '@pecsipark/service-kit';
import { createApp, type App } from '../src/app';
import { createDb, type Db } from '../src/db';
import type { Api } from '../src/api';

const url = process.env['CARPARK_TEST_DATABASE_URL'];
const seedFile = path.join(import.meta.dir, '../seed/mik-car-parks.json');

describe.skipIf(!url)('Car Park Service (Postgres + in-memory bus)', () => {
	let db: Db;
	let bus: MemoryBus;
	let app: App;
	const [client] = createClient<Api>('/rpc');

	beforeAll(() => {
		db = createDb(url!);
	});

	afterAll(async () => {
		await db.close();
	});

	beforeEach(async () => {
		await db.orm.public.CarPark.where((c) => c.id.neq('')).deleteAll();
		bus = new MemoryBus();
		app = createApp({
			config: { port: 0, databaseUrl: url!, rabbitmqUrl: '', seedFile },
			db: () => db,
			bus,
			now: () => new Date('2026-12-01T08:00:00Z')
		});
		await app.start();
	});

	test('seeds the five MIK car parks and announces them', async () => {
		const res = await client.carParks.list.$query.handle(app.rpcHandler, {});
		expect(res.isOK()).toBe(true);
		const ids = (res.result as { id: string }[]).map((c) => c.id).sort();
		expect(ids).toEqual(['jurisics', 'mik-east', 'mik-main', 'mik-north', 'mik-south']);
		expect(bus.eventsOf('carpark.changed')).toHaveLength(5);
		expect(bus.eventsOf('occupancy.updated')).toHaveLength(5);
	});

	test('announces every car park again when a consumer asks for a sync', async () => {
		bus.clear();
		await bus.publish('sync.requested', { service: 'finder', at: '2026-12-01T08:00:00.000Z' });
		expect(bus.eventsOf('carpark.changed')).toHaveLength(5);
	});

	test('seeding again keeps admin edits', async () => {
		await app.modules.carParks.update('mik-main', { capacity: 50 });
		await app.modules.carParks.seed();
		await app.modules.carParks.load();
		expect(app.modules.carParks.get('mik-main').capacity).toBe(50);
	});

	test('gate events change the count, persist it and publish occupancy.updated', async () => {
		bus.clear();
		await bus.publish('gate.entered', { carParkId: 'mik-south', at: '2026-12-01T08:00:00.000Z' });
		await bus.publish('gate.entered', { carParkId: 'mik-south', at: '2026-12-01T08:00:01.000Z' });
		await bus.publish('gate.exited', { carParkId: 'mik-south', at: '2026-12-01T08:00:02.000Z' });

		const view = app.modules.carParks.get('mik-south');
		expect(view.occupied).toBe(1);
		expect(view.free).toBe(view.capacity - 1);

		const stored = await db.orm.public.CarPark.where({ id: 'mik-south' }).first();
		expect(stored?.occupied).toBe(1);

		const updates = bus.eventsOf('occupancy.updated');
		expect(updates.map((u) => u.occupied)).toEqual([1, 2, 1]);
	});

	test('a car park fills up and turns full', async () => {
		const capacity = app.modules.carParks.get('mik-south').capacity;
		for (let i = 0; i < capacity + 3; i++) {
			await bus.publish('gate.entered', { carParkId: 'mik-south', at: '2026-12-01T08:00:00.000Z' });
		}
		const view = app.modules.carParks.get('mik-south');
		expect(view.occupied).toBe(capacity);
		expect(view.status).toBe('full');
	});

	test('concurrent gate events are applied one by one', async () => {
		await Promise.all(Array.from({ length: 10 }, () => app.modules.carParks.handleGate('mik-east', 'entered')));
		expect(app.modules.carParks.get('mik-east').occupied).toBe(10);
	});

	test('closing a car park through the API publishes carpark.changed', async () => {
		bus.clear();
		const res = await client.carParks.update.$command.handle(app.rpcHandler, { id: 'mik-north', closed: true });
		expect(res.isOK()).toBe(true);
		expect((res.result as { status: string }).status).toBe('closed');
		expect(bus.eventsOf('carpark.changed')[0]?.closed).toBe(true);
		expect(bus.eventsOf('occupancy.updated')[0]?.status).toBe('closed');
	});

	test('rejects invalid input and unknown car parks', async () => {
		const invalid = await client.carParks.update.$command.handle(app.rpcHandler, { id: 'mik-north', capacity: -4 });
		expect(invalid.isError('INVALID_ARGUMENT')).toBe(true);
		const missing = await client.carParks.get.$query.handle(app.rpcHandler, { id: 'nope' });
		expect(missing.isError('NOT_FOUND')).toBe(true);
	});
});

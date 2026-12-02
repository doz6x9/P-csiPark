import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { createClient } from '@atom-forge/rpc';
import { MemoryBus } from '@pecsipark/service-kit';
import { createApp, type App } from '../src/app';
import { createDb, type Db } from '../src/db';
import type { Api } from '../src/api';

const url = process.env['FINDER_TEST_DATABASE_URL'];

describe.skipIf(!url)('Finder Service (Postgres + in-memory bus)', () => {
	let db: Db;
	let bus: MemoryBus;
	let app: App;
	let clock = new Date('2026-12-01T08:00:00Z').getTime();
	const [client] = createClient<Api>('/rpc');
	const iso = () => new Date(clock).toISOString();

	const occupancy = (carParkId: string, occupied: number, capacity = 40) =>
		bus.publish('occupancy.updated', {
			carParkId,
			occupied,
			capacity,
			free: capacity - occupied,
			closed: false,
			status: occupied >= capacity ? 'full' : (capacity - occupied) / capacity < 0.25 ? 'filling_up' : 'available',
			at: iso()
		});

	const changed = (carParkId: string, lat: number, lon: number) =>
		bus.publish('carpark.changed', { carParkId, name: carParkId, lat, lon, capacity: 40, closed: false, at: iso() });

	beforeAll(() => {
		db = createDb(url!);
	});

	afterAll(async () => {
		await db.close();
	});

	beforeEach(async () => {
		await db.orm.public.OccupancySample.where((s) => s.id.gte(0)).deleteAll();
		await db.orm.public.KnownCarPark.where((c) => c.id.neq('')).deleteAll();
		clock = new Date('2026-12-01T08:00:00Z').getTime();
		bus = new MemoryBus();
		app = createApp({
			config: { port: 0, databaseUrl: url!, rabbitmqUrl: '', sampleIntervalSeconds: 30, historyDays: 7 },
			db: () => db,
			bus,
			now: () => new Date(clock)
		});
		await app.start();
	});

	test('asks for a sync on start', () => {
		expect(bus.eventsOf('sync.requested')[0]?.service).toBe('finder');
	});

	test('builds its read model from events and ranks the car parks', async () => {
		await changed('mik-main', 46.0806195, 18.2106965);
		await changed('jurisics', 46.0818556, 18.2102118);
		await occupancy('mik-main', 39);
		await occupancy('jurisics', 5);

		const res = await client.finder.recommend.$query.handle(app.rpcHandler, {});
		expect(res.isOK()).toBe(true);
		const ranked = res.result as { id: string; free: number }[];
		expect(ranked.map((r) => r.id)).toEqual(['jurisics', 'mik-main']);
		expect(ranked[0]!.free).toBe(35);

		const stored = await db.orm.public.KnownCarPark.all();
		expect(stored).toHaveLength(2);
	});

	test('throttles the stored history but keeps status changes', async () => {
		await changed('mik-main', 46.0806195, 18.2106965);
		await occupancy('mik-main', 10); // stored (first)
		clock += 5_000;
		await occupancy('mik-main', 11); // too soon: skipped
		clock += 30_000;
		await occupancy('mik-main', 12); // interval passed: stored
		clock += 1_000;
		await occupancy('mik-main', 31); // status changed to filling_up: stored
		const rows = await db.orm.public.OccupancySample.all();
		expect(rows.map((r) => r.occupied)).toEqual([10, 12, 31]);
	});

	test('reports a filling trend after the morning rush starts', async () => {
		await changed('mik-main', 46.0806195, 18.2106965);
		for (let i = 0; i <= 10; i++) {
			await occupancy('mik-main', 5 + i * 3);
			clock += 60_000;
		}
		const res = await client.finder.trends.$query.handle(app.rpcHandler, {});
		const [trend] = res.result as { id: string; trend: { direction: string } }[];
		expect(trend!.trend.direction).toBe('filling');
	});

	test('returns bucketed history for the charts', async () => {
		await changed('mik-main', 46.0806195, 18.2106965);
		await changed('jurisics', 46.0818556, 18.2102118);
		await occupancy('mik-main', 10);
		await occupancy('jurisics', 20);
		clock += 11 * 60_000;
		await occupancy('mik-main', 30);

		const one = await client.finder.history.$query.handle(app.rpcHandler, { carParkId: 'mik-main', hours: 1 });
		expect((one.result as unknown[]).length).toBe(2);
		const all = await client.finder.history.$query.handle(app.rpcHandler, { hours: 1 });
		expect((all.result as { occupied: number }[])[0]!.occupied).toBe(30);
	});

	test('rejects a bad starting point', async () => {
		const res = await client.finder.recommend.$query.handle(app.rpcHandler, { from: { lat: 300, lon: 0 } });
		expect(res.isError('INVALID_ARGUMENT')).toBe(true);
	});

	test('prunes history older than the retention period', async () => {
		await changed('mik-main', 46.0806195, 18.2106965);
		await occupancy('mik-main', 10);
		clock += 8 * 86_400_000;
		await app.modules.finder.prune();
		expect(await db.orm.public.OccupancySample.all()).toHaveLength(0);
	});
});

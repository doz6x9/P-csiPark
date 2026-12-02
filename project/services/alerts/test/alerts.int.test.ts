import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { createClient } from '@atom-forge/rpc';
import type { CarParkStatus } from '@pecsipark/contracts';
import { MemoryBus } from '@pecsipark/service-kit';
import { createApp, type App } from '../src/app';
import { createDb, type Db } from '../src/db';
import type { Api } from '../src/api';

const url = process.env['ALERTS_TEST_DATABASE_URL'];

describe.skipIf(!url)('Alerts Service (Postgres + in-memory bus)', () => {
	let db: Db;
	let bus: MemoryBus;
	let app: App;
	let clock = 0;
	const [client] = createClient<Api>('/rpc');

	const status = (carParkId: string, s: CarParkStatus, free = 3) =>
		bus.publish('occupancy.updated', {
			carParkId,
			occupied: 40 - free,
			capacity: 40,
			free,
			closed: s === 'closed',
			status: s,
			at: new Date(clock).toISOString()
		});

	beforeAll(() => {
		db = createDb(url!);
	});

	afterAll(async () => {
		await db.close();
	});

	beforeEach(async () => {
		await db.orm.public.Alert.where((a) => a.id.neq('')).deleteAll();
		await db.orm.public.Watch.where((w) => w.id.neq('')).deleteAll();
		clock = new Date('2026-12-01T08:00:00Z').getTime();
		bus = new MemoryBus();
		app = createApp({
			config: { port: 0, databaseUrl: url!, rabbitmqUrl: '', cooldownMinutes: 10 },
			db: () => db,
			bus,
			now: () => new Date(clock)
		});
		await app.start();
		await bus.publish('carpark.changed', {
			carParkId: 'mik-east',
			name: 'MIK East',
			lat: 46.0797619,
			lon: 18.2132777,
			capacity: 40,
			closed: false,
			at: new Date(clock).toISOString()
		});
	});

	test('a watcher is alerted when a full car park has space again', async () => {
		const add = await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		expect(add.isOK()).toBe(true);

		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);

		const [event] = bus.eventsOf('alert.created');
		expect(event).toMatchObject({ userId: 'u1', carParkId: 'mik-east', kind: 'free_again', text: 'MIK East has free spaces again (1 free).' });

		const list = await client.alerts.list.$query.handle(app.rpcHandler, { userId: 'u1' });
		expect((list.result as unknown[]).length).toBe(1);
	});

	test('users who do not watch the car park get nothing', async () => {
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'almost_full' });
		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);
		expect(bus.eventsOf('alert.created')).toHaveLength(0);
	});

	test('the cooldown stops a flapping car park from spamming', async () => {
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);
		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);
		expect(bus.eventsOf('alert.created')).toHaveLength(1);
		clock += 11 * 60_000;
		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);
		expect(bus.eventsOf('alert.created')).toHaveLength(2);
	});

	test('closing reaches every watcher once, whatever they watch', async () => {
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'almost_full' });
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u2', carParkId: 'mik-east', kind: 'almost_full' });
		await status('mik-east', 'available', 20);
		await status('mik-east', 'closed', 0);
		const events = bus.eventsOf('alert.created');
		expect(events.map((e) => e.userId).sort()).toEqual(['u1', 'u2']);
		expect(events.every((e) => e.kind === 'closed')).toBe(true);
	});

	test('adding the same watch twice keeps one, and removing it stops the alerts', async () => {
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		const again = await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		const watches = await client.watches.list.$query.handle(app.rpcHandler, { userId: 'u1' });
		expect((watches.result as unknown[]).length).toBe(1);
		expect((watches.result as { carParkName: string }[])[0]!.carParkName).toBe('MIK East');

		await client.watches.remove.$command.handle(app.rpcHandler, { userId: 'u1', watchId: (again.result as { id: string }).id });
		await status('mik-east', 'full', 0);
		await status('mik-east', 'filling_up', 1);
		expect(bus.eventsOf('alert.created')).toHaveLength(0);
	});

	test('a user cannot remove somebody else’s watch', async () => {
		const add = await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'free_again' });
		const res = await client.watches.remove.$command.handle(app.rpcHandler, { userId: 'u2', watchId: (add.result as { id: string }).id });
		expect(res.result).toEqual({ removed: 0 });
		const watches = await client.watches.list.$query.handle(app.rpcHandler, { userId: 'u1' });
		expect((watches.result as unknown[]).length).toBe(1);
	});

	test('unknown car parks cannot be watched', async () => {
		const res = await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'nowhere', kind: 'free_again' });
		expect(res.isError('NOT_FOUND')).toBe(true);
	});

	test('marking alerts as read updates the unread count', async () => {
		await client.watches.add.$command.handle(app.rpcHandler, { userId: 'u1', carParkId: 'mik-east', kind: 'almost_full' });
		await status('mik-east', 'available', 20);
		await status('mik-east', 'filling_up', 5);
		const count = await client.alerts.unreadCount.$query.handle(app.rpcHandler, { userId: 'u1' });
		expect(count.result).toEqual({ unread: 1 });
		const marked = await client.alerts.markRead.$command.handle(app.rpcHandler, { userId: 'u1' });
		expect(marked.result).toEqual({ unread: 0 });
	});
});

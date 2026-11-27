import { describe, expect, test } from 'bun:test';
import { createClient } from '@atom-forge/rpc';
import { MemoryBus } from '@pecsipark/service-kit';
import { createApp } from '../src/app';
import { seededRandom } from '../src/modules/planner';
import type { Api } from '../src/api';

function setup(start = '2026-12-01T07:00:00Z') {
	let real = new Date(start).getTime();
	const bus = new MemoryBus();
	const app = createApp({
		config: { port: 0, rabbitmqUrl: '', speed: 60, startHour: null, timeZone: 'Europe/Budapest', tickMs: 1000 },
		bus,
		now: () => new Date(real),
		random: seededRandom(11)
	});
	return { bus, app, advance: (ms: number) => (real += ms) };
}

const announce = (bus: MemoryBus) =>
	bus.publish('carpark.changed', {
		carParkId: 'mik-main',
		name: 'MIK Main',
		lat: 46.0806195,
		lon: 18.2106965,
		capacity: 39,
		closed: false,
		at: '2026-12-01T07:00:00.000Z'
	});

describe('Gate Simulator', () => {
	test('asks the Car Park Service for a sync when it starts', async () => {
		const { bus, app } = setup();
		await app.start({ timer: false });
		expect(bus.eventsOf('sync.requested')).toEqual([{ service: 'gate-simulator', at: '2026-12-01T07:00:00.000Z' }]);
	});

	test('publishes gate events for the car parks it knows', async () => {
		const { bus, app, advance } = setup();
		await app.start({ timer: false });
		await announce(bus);
		advance(60_000); // one real minute = one simulated hour at speed 60
		const moves = await app.modules.simulator.tick();
		expect(moves.length).toBeGreaterThan(0);
		expect(bus.eventsOf('gate.entered').length).toBeGreaterThan(0);
		expect(bus.eventsOf('gate.entered').every((e) => e.carParkId === 'mik-main')).toBe(true);
	});

	test('does nothing while paused', async () => {
		const { bus, app, advance } = setup();
		await app.start({ timer: false });
		await announce(bus);
		const client = createClient<Api>('/rpc')[0];
		await client.simulator.setSpeed.$command.handle(app.rpcHandler, { speed: 0 });
		advance(60_000);
		expect(await app.modules.simulator.tick()).toEqual([]);
	});

	test('reports its status over RPC', async () => {
		const { bus, app } = setup();
		await app.start({ timer: false });
		await announce(bus);
		const client = createClient<Api>('/rpc')[0];
		const res = await client.simulator.setHour.$command.handle(app.rpcHandler, { hour: 9 });
		expect(res.isOK()).toBe(true);
		const status = res.result as { demand: number; carParks: unknown[] };
		expect(status.demand).toBeGreaterThan(0.9);
		expect(status.carParks).toHaveLength(1);
	});

	test('rejects an out-of-range speed', async () => {
		const { app } = setup();
		const client = createClient<Api>('/rpc')[0];
		const res = await client.simulator.setSpeed.$command.handle(app.rpcHandler, { speed: 10_000 });
		expect(res.isError('INVALID_ARGUMENT')).toBe(true);
	});
});

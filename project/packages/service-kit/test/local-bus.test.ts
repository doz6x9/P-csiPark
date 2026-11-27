import { describe, expect, test } from 'bun:test';
import { connectBus, LocalBus } from '../src/bus';

const gate = { carParkId: 'mik-main', at: '2026-12-01T08:00:00.000Z' };

describe('LocalBus', () => {
	test('delivers in order only to matching subscribers', async () => {
		const bus = new LocalBus();
		const got: string[] = [];
		await bus.subscribe('a', ['gate.entered', 'gate.exited'], (name) => {
			got.push(name);
		});
		await bus.subscribe('b', ['occupancy.updated'], () => {
			got.push('wrong');
		});
		await bus.publish('gate.entered', gate);
		await bus.publish('gate.exited', gate);
		await Bun.sleep(5);
		expect(got).toEqual(['gate.entered', 'gate.exited']);
	});

	test('a failing handler does not affect the publisher or the other subscribers', async () => {
		const bus = new LocalBus();
		const got: string[] = [];
		await bus.subscribe('bad', ['gate.entered'], () => {
			throw new Error('boom');
		});
		await bus.subscribeTransient(['gate.entered'], (name) => {
			got.push(name);
		});
		await bus.publish('gate.entered', gate);
		await bus.publish('gate.entered', gate);
		await Bun.sleep(5);
		expect(got).toHaveLength(2);
	});

	test('rejects an invalid payload at publish time', async () => {
		const bus = new LocalBus();
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		await expect(bus.publish('gate.entered', { carParkId: '' } as any)).rejects.toThrow();
	});

	test('connectBus("memory") returns one bus for the whole process', async () => {
		expect(await connectBus('memory')).toBe(await connectBus('memory'));
	});
});

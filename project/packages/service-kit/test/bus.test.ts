import { describe, expect, test } from 'bun:test';
import { MemoryBus } from '../src';

describe('MemoryBus', () => {
	test('delivers events only to subscribers of that event', async () => {
		const bus = new MemoryBus();
		const seen: string[] = [];
		await bus.subscribe('a', ['gate.entered'], (name, payload) => {
			seen.push(`${name}:${(payload as { carParkId: string }).carParkId}`);
		});
		await bus.publish('gate.entered', { carParkId: 'mik-main', at: '2026-12-01T08:00:00.000Z' });
		await bus.publish('gate.exited', { carParkId: 'mik-main', at: '2026-12-01T08:00:01.000Z' });
		expect(seen).toEqual(['gate.entered:mik-main']);
		expect(bus.published).toHaveLength(2);
	});

	test('validates payloads like the real bus', async () => {
		const bus = new MemoryBus();
		// @ts-expect-error: the payload is deliberately wrong
		await expect(bus.publish('gate.entered', { carParkId: '' })).rejects.toThrow();
	});
});

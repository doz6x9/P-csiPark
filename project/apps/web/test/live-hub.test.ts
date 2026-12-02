import { describe, expect, test } from 'bun:test';
import { LiveHub, sseMessage } from '#server/application/modules/live/hub';

const occupancy = {
	carParkId: 'mik-main',
	occupied: 30,
	capacity: 39,
	free: 9,
	closed: false,
	status: 'available' as const,
	at: '2026-12-01T08:00:00.000Z'
};

const alert = {
	alertId: 'a1',
	userId: 'user-1',
	carParkId: 'mik-main',
	kind: 'free_again' as const,
	text: 'MIK Main has free spaces again.',
	at: '2026-12-01T08:00:00.000Z'
};

describe('sseMessage', () => {
	test('formats an event with a JSON payload and a blank line', () => {
		expect(sseMessage('occupancy', { a: 1 })).toBe('event: occupancy\ndata: {"a":1}\n\n');
	});
});

describe('LiveHub', () => {
	test('car-park events go to every stream', () => {
		const hub = new LiveHub();
		const a: string[] = [];
		const b: string[] = [];
		hub.add(null, (c) => a.push(c));
		hub.add('user-1', (c) => b.push(c));
		hub.publish({ type: 'occupancy', data: occupancy });
		expect(a).toHaveLength(1);
		expect(b).toHaveLength(1);
		expect(a[0]).toStartWith('event: occupancy\n');
	});

	test('an alert only reaches the streams of its own user', () => {
		const hub = new LiveHub();
		const anon: string[] = [];
		const owner: string[] = [];
		const other: string[] = [];
		hub.add(null, (c) => anon.push(c));
		hub.add('user-1', (c) => owner.push(c));
		hub.add('user-2', (c) => other.push(c));
		hub.publish({ type: 'alert', data: alert });
		expect(owner).toHaveLength(1);
		expect(anon).toHaveLength(0);
		expect(other).toHaveLength(0);
	});

	test('removing a stream stops its messages', () => {
		const hub = new LiveHub();
		const got: string[] = [];
		const remove = hub.add(null, (c) => got.push(c));
		expect(hub.size).toBe(1);
		remove();
		expect(hub.size).toBe(0);
		hub.publish({ type: 'occupancy', data: occupancy });
		expect(got).toHaveLength(0);
	});

	test('a stream that throws is dropped, the others still get the event', () => {
		const hub = new LiveHub();
		const got: string[] = [];
		hub.add(null, () => {
			throw new Error('closed');
		});
		hub.add(null, (c) => got.push(c));
		hub.publish({ type: 'occupancy', data: occupancy });
		expect(got).toHaveLength(1);
		expect(hub.size).toBe(1);
	});

	test('heartbeat sends an SSE comment line', () => {
		const hub = new LiveHub();
		const got: string[] = [];
		hub.add(null, (c) => got.push(c));
		hub.heartbeat();
		expect(got).toEqual([': ping\n\n']);
	});
});

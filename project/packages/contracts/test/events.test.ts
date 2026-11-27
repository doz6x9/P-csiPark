import { describe, expect, test } from 'bun:test';
import { isEventName, parseEvent } from '../src';

describe('event contracts', () => {
	test('accepts a valid occupancy update', () => {
		const event = parseEvent('occupancy.updated', {
			carParkId: 'mik-main',
			occupied: 3,
			capacity: 39,
			free: 36,
			closed: false,
			status: 'available',
			at: '2026-12-01T08:00:00.000Z'
		});
		expect(event.free).toBe(36);
	});

	test('rejects a payload with a missing field', () => {
		expect(() => parseEvent('gate.entered', { at: '2026-12-01T08:00:00.000Z' })).toThrow();
	});

	test('rejects an unknown status', () => {
		expect(() =>
			parseEvent('occupancy.updated', {
				carParkId: 'x',
				occupied: 0,
				capacity: 1,
				free: 1,
				closed: false,
				status: 'half-full',
				at: '2026-12-01T08:00:00.000Z'
			})
		).toThrow();
	});

	test('knows its event names', () => {
		expect(isEventName('gate.exited')).toBe(true);
		expect(isEventName('gate.opened')).toBe(false);
	});
});

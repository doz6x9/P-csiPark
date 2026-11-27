import { describe, expect, test } from 'bun:test';
import { applyGateEvent } from '../src/modules/occupancy';

describe('applyGateEvent', () => {
	test('a car entering takes a space', () => {
		expect(applyGateEvent({ capacity: 10, occupied: 3, closed: false }, 'entered')).toBe(4);
	});

	test('a car leaving frees a space', () => {
		expect(applyGateEvent({ capacity: 10, occupied: 3, closed: false }, 'exited')).toBe(2);
	});

	test('a full car park ignores one more entry', () => {
		expect(applyGateEvent({ capacity: 10, occupied: 10, closed: false }, 'entered')).toBeNull();
	});

	test('an empty car park ignores an exit', () => {
		expect(applyGateEvent({ capacity: 10, occupied: 0, closed: false }, 'exited')).toBeNull();
	});

	test('a closed car park accepts no entries but still lets cars leave', () => {
		expect(applyGateEvent({ capacity: 10, occupied: 4, closed: true }, 'entered')).toBeNull();
		expect(applyGateEvent({ capacity: 10, occupied: 4, closed: true }, 'exited')).toBe(3);
	});

	test('after the capacity is lowered below the count, entries stop until cars leave', () => {
		expect(applyGateEvent({ capacity: 5, occupied: 8, closed: false }, 'entered')).toBeNull();
		expect(applyGateEvent({ capacity: 5, occupied: 8, closed: false }, 'exited')).toBe(7);
	});
});

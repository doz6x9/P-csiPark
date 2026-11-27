import { describe, expect, test } from 'bun:test';
import { freeSpaces, statusFor } from '../src';

describe('statusFor', () => {
	test('plenty of space is available', () => {
		expect(statusFor(40, 10, false)).toBe('available');
	});

	test('exactly 25% free is still available', () => {
		expect(statusFor(40, 30, false)).toBe('available');
	});

	test('under 25% free is filling up', () => {
		expect(statusFor(40, 31, false)).toBe('filling_up');
	});

	test('no free space is full', () => {
		expect(statusFor(40, 40, false)).toBe('full');
		expect(statusFor(40, 45, false)).toBe('full');
	});

	test('closed wins over everything', () => {
		expect(statusFor(40, 0, true)).toBe('closed');
		expect(statusFor(40, 40, true)).toBe('closed');
	});
});

describe('freeSpaces', () => {
	test('is never negative', () => {
		expect(freeSpaces(10, 12)).toBe(0);
		expect(freeSpaces(10, 4)).toBe(6);
	});
});

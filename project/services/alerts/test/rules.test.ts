import { describe, expect, test } from 'bun:test';
import { alertForTransition, alertText, watchKindsFor } from '../src/modules/rules';

describe('alertForTransition', () => {
	test('nothing on the first status after a start', () => {
		expect(alertForTransition(undefined, 'full')).toBeNull();
	});

	test('nothing when the status stays the same', () => {
		expect(alertForTransition('filling_up', 'filling_up')).toBeNull();
	});

	test('free again when a full car park gets a space', () => {
		expect(alertForTransition('full', 'filling_up')).toBe('free_again');
		expect(alertForTransition('full', 'available')).toBe('free_again');
	});

	test('almost full when an available car park starts filling up', () => {
		expect(alertForTransition('available', 'filling_up')).toBe('almost_full');
		expect(alertForTransition('available', 'full')).toBe('almost_full');
	});

	test('no alert while it keeps filling (filling up → full)', () => {
		expect(alertForTransition('filling_up', 'full')).toBeNull();
		expect(alertForTransition('filling_up', 'available')).toBeNull();
	});

	test('closing and reopening', () => {
		expect(alertForTransition('available', 'closed')).toBe('closed');
		expect(alertForTransition('closed', 'available')).toBe('reopened');
		expect(alertForTransition('closed', 'full')).toBe('reopened');
	});
});

describe('watchKindsFor', () => {
	test('closing concerns every watcher, the others only their own kind', () => {
		expect(watchKindsFor('closed')).toEqual(['free_again', 'almost_full']);
		expect(watchKindsFor('free_again')).toEqual(['free_again']);
	});
});

describe('alertText', () => {
	test('reads naturally', () => {
		expect(alertText('free_again', 'MIK East', 2)).toBe('MIK East has free spaces again (2 free).');
		expect(alertText('almost_full', 'MIK Main', 1)).toBe('MIK Main is almost full: only 1 space left.');
		expect(alertText('closed', 'MIK North', 0)).toBe('MIK North has been closed.');
	});
});

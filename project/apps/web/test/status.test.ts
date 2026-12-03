import { describe, expect, test } from 'bun:test';
import { carParkStatusSchema } from '@pecsipark/contracts';
import { ago, statusChip, statusColor, statusText, trendText } from '../src/routes/(+lib)/status';

describe('status display tables', () => {
	test('cover every car park status', () => {
		for (const status of carParkStatusSchema.options) {
			expect(statusColor[status]).toMatch(/^#[0-9a-f]{6}$/);
			expect(statusChip[status]).toBeDefined();
			expect(statusText[status]).toBeTruthy();
		}
	});
});

describe('trendText', () => {
	test('is steady without a trend', () => {
		expect(trendText(undefined)).toBe('Steady');
		expect(trendText({ direction: 'steady', freePerHour: 0 })).toBe('Steady');
	});

	test('shows how fast spaces go or come back', () => {
		expect(trendText({ direction: 'filling', freePerHour: -12 })).toBe('Filling up (−12/h)');
		expect(trendText({ direction: 'emptying', freePerHour: 8 })).toBe('Emptying (+8/h)');
	});
});

describe('ago', () => {
	const now = Date.UTC(2026, 11, 1, 12, 0, 0);
	const before = (seconds: number) => new Date(now - seconds * 1000).toISOString();

	test('says never without a time', () => {
		expect(ago(null, now)).toBe('never');
	});

	test('rounds to the nearest sensible unit', () => {
		expect(ago(before(10), now)).toBe('just now');
		expect(ago(before(45), now)).toBe('1 min ago');
		expect(ago(before(5 * 60), now)).toBe('5 min ago');
		expect(ago(before(2 * 3600), now)).toBe('2 h ago');
		expect(ago(before(3 * 86_400), now)).toBe('3 d ago');
	});

	test('treats a time in the future as just now', () => {
		expect(ago(before(-120), now)).toBe('just now');
	});
});

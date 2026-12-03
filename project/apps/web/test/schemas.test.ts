import { describe, expect, test } from 'bun:test';
import { LoginSchema, RegisterSchema } from '../shared/schemas/auth';

function messages(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
	return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
}

describe('RegisterSchema', () => {
	test('accepts a valid sign-up and trims the name', () => {
		const result = RegisterSchema.safeParse({ name: '  Kata  ', email: 'kata@example.com', password: 'longenough' });
		expect(result.success).toBe(true);
		expect(result.data?.name).toBe('Kata');
	});

	test('explains each problem under its field', () => {
		const result = RegisterSchema.safeParse({ name: '   ', email: 'not-an-email', password: 'short' });
		expect(messages(result)).toEqual({
			name: 'Tell us your name.',
			email: 'Enter a valid e-mail address.',
			password: 'Use at least 8 characters.'
		});
	});

	test('limits the length of the name', () => {
		const result = RegisterSchema.safeParse({ name: 'x'.repeat(61), email: 'a@b.hu', password: 'longenough' });
		expect(messages(result)).toEqual({ name: 'Use at most 60 characters.' });
	});
});

describe('LoginSchema', () => {
	test('asks for the missing fields', () => {
		const result = LoginSchema.safeParse({ email: undefined, password: '' });
		expect(messages(result)).toEqual({ email: 'This field is required.', password: 'Enter your password.' });
	});
});

import { requiredText, z } from './zod';

export const RegisterSchema = z.object({
	name: requiredText(60, 'Tell us your name.'),
	email: z.email().max(120),
	password: z.string().min(8, 'Use at least 8 characters.').max(200)
});

export const LoginSchema = z.object({
	email: z.email().max(120),
	password: z.string().min(1, 'Enter your password.').max(200)
});

export type RegisterInput = z.input<typeof RegisterSchema>;
export type LoginInput = z.input<typeof LoginSchema>;

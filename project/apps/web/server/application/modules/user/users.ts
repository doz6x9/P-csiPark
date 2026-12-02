import { log } from '@pecsipark/service-kit';
import { moduleError } from '#server/lib/module/module-error';
import { uniqueViolation } from '#server/lib/db-errors';
import { defineModule } from '../../layers';
import type { ActorUser } from './types';

export type AuthConfig = {
	auth: {
		sessionDays: number;
		secureCookies: boolean;
		/** When both are set, this admin account is created (or its password reset) at start-up. */
		adminEmail: string;
		adminPassword: string;
		adminName: string;
	};
};

type UserRow = { id: string; email: string; name: string; passwordHash: string; role: string };

export function toActorUser(row: Pick<UserRow, 'id' | 'email' | 'name' | 'role'>): ActorUser {
	return { id: row.id, email: row.email, name: row.name, roles: row.role === 'admin' ? ['admin'] : [] };
}

/** SHA-256 of the session token: a leaked database does not leak usable cookies. */
async function hashToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
	return Buffer.from(digest).toString('hex');
}

function newToken(): string {
	return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
}

let dummyHash: string | undefined;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const usersModule = defineModule((config, services) => {
	const db = () => services.prisma.db();

	async function register(input: { email: string; name: string; password: string }) {
		const email = normalizeEmail(input.email);
		try {
			const row = await db().orm.public.User.create({
				email,
				name: input.name.trim(),
				passwordHash: await Bun.password.hash(input.password),
				role: 'user'
			});
			return toActorUser(row);
		} catch (error) {
			if (uniqueViolation(error) !== null) return moduleError('EMAIL_TAKEN');
			throw error;
		}
	}

	/** Checks the password; the same answer for an unknown e-mail and a wrong password. */
	async function authenticate(emailInput: string, password: string) {
		const row = await db().orm.public.User.where({ email: normalizeEmail(emailInput) }).first();
		if (!row) {
			// Spend the same time as a real check, so response times do not reveal which e-mails exist.
			dummyHash ??= await Bun.password.hash('not-a-real-password');
			await Bun.password.verify(password, dummyHash);
			return moduleError('INVALID_CREDENTIALS');
		}
		if (!(await Bun.password.verify(password, row.passwordHash))) return moduleError('INVALID_CREDENTIALS');
		return toActorUser(row);
	}

	async function createSession(userId: string) {
		const token = newToken();
		const expiresAt = new Date(Date.now() + config.auth.sessionDays * 86_400_000);
		await db().orm.public.Session.create({ id: await hashToken(token), userId, expiresAt });
		return { token, expiresAt };
	}

	async function resolveSession(token: string | null): Promise<ActorUser | null> {
		if (!token) return null;
		const session = await db().orm.public.Session.where({ id: await hashToken(token) }).first();
		if (!session) return null;
		if (session.expiresAt.getTime() < Date.now()) {
			await db().orm.public.Session.where({ id: session.id }).deleteAll();
			return null;
		}
		const row = await db().orm.public.User.where({ id: session.userId }).first();
		return row ? toActorUser(row) : null;
	}

	async function deleteSession(token: string) {
		await db().orm.public.Session.where({ id: await hashToken(token) }).deleteAll();
	}

	/** Creates the configured admin account, or resets its password and role if it exists. */
	async function ensureAdmin() {
		const { adminEmail, adminPassword, adminName } = config.auth;
		if (!adminEmail || !adminPassword) return;
		const email = normalizeEmail(adminEmail);
		const passwordHash = await Bun.password.hash(adminPassword);
		const existing = await db().orm.public.User.where({ email }).first();
		if (existing) await db().orm.public.User.where({ id: existing.id }).update({ passwordHash, role: 'admin' });
		else await db().orm.public.User.create({ email, name: adminName, passwordHash, role: 'admin' });
		log.info(`admin account ready: ${email}`);
	}

	return { register, authenticate, createSession, resolveSession, deleteSession, ensureAdmin };
});

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import type { Unit } from '@atom-forge/laminar';
import postgres from '@prisma/orm-postgres/runtime';
import { ModuleError } from '#server/lib/module/module-error';
import { contract } from '#server/application/services/prisma';
import { usersModule } from '#server/application/modules/user/users';

const url = process.env['WEB_TEST_DATABASE_URL'];

describe.skipIf(!url)('users module (Postgres)', () => {
	let db: ReturnType<typeof postgres<typeof contract>>;
	let users: Unit<typeof usersModule>;
	const config = {
		auth: { sessionDays: 30, secureCookies: false, adminEmail: 'Admin@Example.com', adminPassword: 'admin-pass-1', adminName: 'Admin' }
	};

	beforeAll(() => {
		db = postgres({ contract, url: url! });
		// The module only needs the auth config and the Prisma service.
		const create = usersModule as unknown as (config: unknown, services: unknown) => Unit<typeof usersModule>;
		users = create(config, { prisma: { db: () => db } });
	});

	beforeEach(async () => {
		await db.orm.public.Session.where((s) => s.id.neq('')).deleteAll();
		await db.orm.public.User.where((u) => u.id.neq('')).deleteAll();
	});

	afterAll(async () => {
		await db.close();
	});

	test('register stores a normalised e-mail and a hashed password', async () => {
		const user = await users.register({ email: '  Dip@Example.COM ', name: ' Dip ', password: 'secret-123' });
		expect(user).not.toBeInstanceOf(ModuleError);
		const row = await db.orm.public.User.where({ email: 'dip@example.com' }).first();
		expect(row?.name).toBe('Dip');
		expect(row?.passwordHash).not.toContain('secret-123');
		expect(row?.role).toBe('user');
	});

	test('a second account with the same e-mail is EMAIL_TAKEN', async () => {
		await users.register({ email: 'dip@example.com', name: 'Dip', password: 'secret-123' });
		const again = await users.register({ email: 'DIP@example.com', name: 'Other', password: 'secret-456' });
		expect(again).toBeInstanceOf(ModuleError);
		expect((again as ModuleError).code).toBe('EMAIL_TAKEN');
	});

	test('authenticate gives the same error for a wrong password and an unknown e-mail', async () => {
		await users.register({ email: 'dip@example.com', name: 'Dip', password: 'secret-123' });
		const ok = await users.authenticate('Dip@example.com', 'secret-123');
		expect(ok).toMatchObject({ email: 'dip@example.com', roles: [] });
		const wrong = await users.authenticate('dip@example.com', 'nope');
		const unknown = await users.authenticate('nobody@example.com', 'secret-123');
		expect((wrong as ModuleError).code).toBe('INVALID_CREDENTIALS');
		expect((unknown as ModuleError).code).toBe('INVALID_CREDENTIALS');
	});

	test('a session token resolves to its user and stops working after sign-out', async () => {
		const user = await users.register({ email: 'dip@example.com', name: 'Dip', password: 'secret-123' });
		const { token } = await users.createSession((user as { id: string }).id);
		// Only the hash of the token is stored.
		expect(await db.orm.public.Session.where({ id: token }).first()).toBeFalsy();
		expect(await users.resolveSession(token)).toMatchObject({ email: 'dip@example.com' });
		await users.deleteSession(token);
		expect(await users.resolveSession(token)).toBeNull();
		expect(await users.resolveSession(null)).toBeNull();
		expect(await users.resolveSession('made-up-token')).toBeNull();
	});

	test('an expired session is rejected and removed', async () => {
		const user = await users.register({ email: 'dip@example.com', name: 'Dip', password: 'secret-123' });
		const { token } = await users.createSession((user as { id: string }).id);
		await db.orm.public.Session.where((s) => s.id.neq('')).updateAll({ expiresAt: new Date(Date.now() - 1000) });
		expect(await users.resolveSession(token)).toBeNull();
		expect(await db.orm.public.Session.where((s) => s.id.neq('')).all()).toHaveLength(0);
	});

	test('ensureAdmin creates the admin, and resets its password and role on the next start', async () => {
		await users.ensureAdmin();
		const first = await users.authenticate('admin@example.com', 'admin-pass-1');
		expect(first).toMatchObject({ roles: ['admin'] });

		await db.orm.public.User.where({ email: 'admin@example.com' }).update({ role: 'user', passwordHash: 'x' });
		await users.ensureAdmin();
		expect(await users.authenticate('admin@example.com', 'admin-pass-1')).toMatchObject({ roles: ['admin'] });
		expect(await db.orm.public.User.where((u) => u.id.neq('')).all()).toHaveLength(1);
	});
});

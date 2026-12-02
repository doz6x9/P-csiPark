import { rpc } from '@atom-forge/rpc';
import { expose } from '@atom-forge/expose';
import { defineApi } from '#server/application/layers';
import { views } from '#server/application/exposure/index';
import { withSchema } from '#server/lib/api/schema-rpc';
import { moduleErrorToRpc } from '#server/lib/api/rpc-error';
import { isModuleError } from '#server/lib/module/module-error';
import { SESSION_COOKIE } from '#server/application/api-support/session';
import { LoginSchema, RegisterSchema } from '#shared/schemas/auth';

export const authApi = defineApi((config, modules, apiSupport) => {
	async function signIn(ctx: { cookies: { set(name: string, value: string, options?: object): void } }, userId: string) {
		const session = await modules.users.createSession(userId);
		ctx.cookies.set(SESSION_COOKIE, session.token, {
			...apiSupport.session.cookieOptions(),
			maxAge: config.auth.sessionDays * 86_400
		});
	}

	return {
		/** The signed-in user, or null. */
		me: rpc.query(async (_args, ctx) => {
			const user = apiSupport.guards.requireActor(ctx);
			return user.ok ? expose(user.user, views.user.me) : null;
		}),

		register: withSchema(RegisterSchema).command(async (input, ctx) => {
			const user = await modules.users.register(input);
			if (isModuleError(user)) return moduleErrorToRpc(user);
			await signIn(ctx, user.id);
			return expose(user, views.user.me);
		}),

		login: withSchema(LoginSchema).command(async ({ email, password }, ctx) => {
			const user = await modules.users.authenticate(email, password);
			if (isModuleError(user)) return moduleErrorToRpc(user);
			await signIn(ctx, user.id);
			return expose(user, views.user.me);
		}),

		logout: rpc.command(async (_args, ctx) => {
			const token = apiSupport.session.tokenOf(ctx.request);
			if (token) await modules.users.deleteSession(token);
			ctx.cookies.delete(SESSION_COOKIE, apiSupport.session.cookieOptions());
			return { ok: true };
		})
	};
});

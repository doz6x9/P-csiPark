import { makeServerMiddleware } from '@atom-forge/rpc';
import { defineApiSupport } from '../layers';
import type { ActorUser } from '#server/application/modules/user/types';

export const SESSION_COOKIE = 'pp_session';

export function parseCookies(header: string): Record<string, string> {
	return Object.fromEntries(
		header
			.split(';')
			.filter(Boolean)
			.map((part) => {
				const idx = part.indexOf('=');
				if (idx < 0) return [part.trim(), ''];
				return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim())];
			})
	);
}

/** Puts the request's user and Actor into `ctx.env` for every RPC call, from the session cookie. */
export const sessionSupport = defineApiSupport((config, modules, self) => {
	function tokenOf(request: Request): string | null {
		return parseCookies(request.headers.get('cookie') ?? '')[SESSION_COOKIE] ?? null;
	}

	async function userFromRequest(request: Request): Promise<ActorUser | null> {
		return modules.users.resolveSession(tokenOf(request));
	}

	const cookieOptions = () => ({
		path: '/',
		httpOnly: true,
		sameSite: 'Lax' as const,
		secure: config.auth.secureCookies
	});

	return {
		tokenOf,
		userFromRequest,
		cookieOptions,
		sessionMiddleware: makeServerMiddleware(async (ctx, next) => {
			const user = await userFromRequest(ctx.request);
			if (user) ctx.env.set(self.constants.USER_KEY, user);
			ctx.env.set(self.constants.ACTOR_KEY, modules.actor.create(user));
			return await next();
		})
	};
});

import type { RequestHandler } from './$types';

/** The live stream (Server-Sent Events): car-park updates for everyone, alerts for the signed-in user. */
export const GET: RequestHandler = async ({ request }) => {
	const { app } = await import('#server/app');
	const user = await app.apiSupport.session.userFromRequest(request);
	return app.modules.live.stream(user?.id ?? null, request.signal);
};

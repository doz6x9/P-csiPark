import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

// Runs once when the server starts: the admin account from the environment, and the live-event subscription.
export const init: ServerInit = async () => {
	const { app } = await import('#server/app');
	await app.modules.users.ensureAdmin();
	app.modules.live.ensureStarted().catch(() => {
		/* retried when the first browser connects */
	});
};

// Every client–server call is RPC (/rpc); SvelteKit serves everything else.
export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname === '/rpc' || event.url.pathname.startsWith('/rpc/')) {
		const { rpcHandler } = await import('#server/rpc-handler');
		if (rpcHandler.match(event.request)) return rpcHandler.handle(event.request);
	}
	return resolve(event);
};

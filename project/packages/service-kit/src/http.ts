import type { RpcHandler } from '@atom-forge/rpc';
import { log } from './log';

export type HttpServerOptions = {
	name: string;
	port: number;
	rpc: RpcHandler;
	/** Extra readiness check for /health (for example a database ping). */
	health?: () => Promise<Record<string, unknown>> | Record<string, unknown>;
};

/** Builds the request handler of a service: `/health` plus the RPC API under `/rpc`. */
export function createFetchHandler({ name, rpc, health }: Omit<HttpServerOptions, 'port'>) {
	return async (request: Request): Promise<Response> => {
		const url = new URL(request.url);
		if (url.pathname === '/health') {
			try {
				const details = (await health?.()) ?? {};
				return Response.json({ ok: true, service: name, ...details });
			} catch (error) {
				return Response.json({ ok: false, service: name, error: String(error) }, { status: 503 });
			}
		}
		if (rpc.match(request)) return rpc.handle(request);
		return new Response('Not found', { status: 404 });
	};
}

/** Starts the service's HTTP server on Bun. */
export function startHttpServer(options: HttpServerOptions) {
	const server = Bun.serve({ port: options.port, fetch: createFetchHandler(options) });
	log.info(`listening on http://localhost:${server.port}`);
	return server;
}

import { log } from '@pecsipark/service-kit';
import { defineModule } from '../../layers';
import { LiveHub, sseMessage } from './hub';

const HUB_KEY = Symbol.for('pecsipark.web.live-hub');
type GlobalState = { [HUB_KEY]?: { hub: LiveHub; started: Promise<void> | null } };
const _global = globalThis as unknown as GlobalState;

/** The live stream: one RabbitMQ subscription in the gateway, fanned out to every browser over SSE. */
export const liveModule = defineModule((_config, services) => {
	const state = (_global[HUB_KEY] ??= { hub: new LiveHub(), started: null });
	const hub = state.hub;

	/** Subscribes to the broker once; retries on the next stream if the broker was down. */
	function ensureStarted(): Promise<void> {
		state.started ??= (async () => {
			const bus = await services.bus.connect();
			await bus.subscribeTransient(['occupancy.updated', 'carpark.changed', 'alert.created'], (name, payload) => {
				if (name === 'occupancy.updated') hub.publish({ type: 'occupancy', data: payload as never });
				else if (name === 'carpark.changed') hub.publish({ type: 'carpark', data: payload as never });
				else hub.publish({ type: 'alert', data: payload as never });
			});
			setInterval(() => hub.heartbeat(), 20_000);
			log.info('live stream subscribed to RabbitMQ');
		})().catch((error) => {
			state.started = null;
			throw error;
		});
		return state.started;
	}

	/** The SSE response for one browser. The stream ends when the browser goes away. */
	function stream(userId: string | null, signal: AbortSignal): Response {
		let remove = () => {};
		const body = new ReadableStream<string>({
			start(controller) {
				controller.enqueue('retry: 3000\n\n');
				controller.enqueue(sseMessage('ready', { at: new Date().toISOString() }));
				remove = hub.add(userId, (chunk) => controller.enqueue(chunk));
				signal.addEventListener('abort', () => {
					remove();
					try {
						controller.close();
					} catch {
						/* already closed */
					}
				});
				ensureStarted().catch(() => controller.enqueue(sseMessage('degraded', { reason: 'broker unavailable' })));
			},
			cancel() {
				remove();
			}
		});
		return new Response(body.pipeThrough(new TextEncoderStream()), {
			headers: {
				'content-type': 'text/event-stream',
				'cache-control': 'no-cache, no-transform',
				connection: 'keep-alive',
				'x-accel-buffering': 'no'
			}
		});
	}

	return { stream, ensureStarted, clients: () => hub.size };
});

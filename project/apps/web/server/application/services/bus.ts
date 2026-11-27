import { connectBus, log, type LiveBus } from '@pecsipark/service-kit';
import { defineService } from '../layers';

export type BusConfig = {
	rabbitmq: {
		url: string;
	};
};

const BUS_KEY = Symbol.for('pecsipark.web.bus');
type GlobalState = { [BUS_KEY]?: Promise<LiveBus> };
const _global = globalThis as unknown as GlobalState;

/**
 * The gateway's RabbitMQ connection (or the in-process bus when RABBITMQ_URL is `memory`), used only to receive the live events for the browser stream. Cached on
 * globalThis so `vite dev` reloads do not open a new connection on every edit.
 */
export const busService = defineService((config) => {
	return {
		connect(): Promise<LiveBus> {
			if (!_global[BUS_KEY]) {
				_global[BUS_KEY] = connectBus(config.rabbitmq.url).catch((error) => {
					log.error('could not connect to RabbitMQ; live updates are off', error);
					delete _global[BUS_KEY];
					throw error;
				});
			}
			return _global[BUS_KEY]!;
		}
	};
});

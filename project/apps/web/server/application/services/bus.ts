import { log, RabbitBus } from '@pecsipark/service-kit';
import { defineService } from '../layers';

export type BusConfig = {
	rabbitmq: {
		url: string;
	};
};

const BUS_KEY = Symbol.for('pecsipark.web.bus');
type GlobalState = { [BUS_KEY]?: Promise<RabbitBus> };
const _global = globalThis as unknown as GlobalState;

/**
 * The gateway's RabbitMQ connection, used only to receive the live events for the browser stream. Cached on
 * globalThis so `vite dev` reloads do not open a new connection on every edit.
 */
export const busService = defineService((config) => {
	return {
		connect(): Promise<RabbitBus> {
			if (!_global[BUS_KEY]) {
				_global[BUS_KEY] = RabbitBus.connect(config.rabbitmq.url).catch((error) => {
					log.error('could not connect to RabbitMQ; live updates are off', error);
					delete _global[BUS_KEY];
					throw error;
				});
			}
			return _global[BUS_KEY]!;
		}
	};
});

import { EXCHANGE, type EventName, type EventPayload, parseEvent } from '@pecsipark/contracts';
import amqp from 'amqplib';
import { log } from './log';

export type EventHandler = <N extends EventName>(name: N, payload: EventPayload<N>) => Promise<void> | void;

/**
 * The message bus as the services see it. Services only depend on this interface, so the tests run against the
 * in-memory implementation and production runs against RabbitMQ.
 */
export interface EventBus {
	publish<N extends EventName>(name: N, payload: EventPayload<N>): Promise<void>;
	/** Binds a durable queue (one per consuming service) to the given events and starts consuming. */
	subscribe(queue: string, events: EventName[], handler: EventHandler): Promise<void>;
	close(): Promise<void>;
}

/** In-process bus for tests: delivers every published event to the matching subscribers, in order. */
export class MemoryBus implements EventBus {
	readonly published: { name: EventName; payload: unknown }[] = [];
	private subscribers: { events: Set<EventName>; handler: EventHandler }[] = [];

	async publish<N extends EventName>(name: N, payload: EventPayload<N>): Promise<void> {
		const valid = parseEvent(name, payload);
		this.published.push({ name, payload: valid });
		for (const sub of this.subscribers) {
			if (sub.events.has(name)) await sub.handler(name, valid);
		}
	}

	async subscribe(_queue: string, events: EventName[], handler: EventHandler): Promise<void> {
		this.subscribers.push({ events: new Set(events), handler });
	}

	/** The payloads published under one event name, oldest first. */
	eventsOf<N extends EventName>(name: N): EventPayload<N>[] {
		return this.published.filter((e) => e.name === name).map((e) => e.payload as EventPayload<N>);
	}

	clear() {
		this.published.length = 0;
	}

	async close(): Promise<void> {
		this.subscribers = [];
	}
}

/**
 * In-process bus for `bun run local`, where every service runs in one process without RabbitMQ. Unlike MemoryBus it
 * keeps no history, and it delivers like a broker would: asynchronously, in order per subscriber, and a
 * failing handler is logged without affecting the publisher or the other subscribers.
 */
export class LocalBus implements EventBus {
	private subscribers: { events: Set<EventName>; handler: EventHandler; queue: Promise<void> }[] = [];

	async publish<N extends EventName>(name: N, payload: EventPayload<N>): Promise<void> {
		const valid = parseEvent(name, payload);
		for (const sub of this.subscribers) {
			if (!sub.events.has(name)) continue;
			sub.queue = sub.queue.then(async () => {
				try {
					await sub.handler(name, valid);
				} catch (error) {
					log.error(`failed to handle ${name}`, error);
				}
			});
		}
	}

	async subscribe(_queue: string, events: EventName[], handler: EventHandler): Promise<void> {
		this.subscribers.push({ events: new Set(events), handler, queue: Promise.resolve() });
	}

	async subscribeTransient(events: EventName[], handler: EventHandler): Promise<void> {
		await this.subscribe('', events, handler);
	}

	/** Shared by everything in the process, so one part closing it must not cut off the others. */
	async close(): Promise<void> {}
}

/** A bus that can also feed a live stream (the gateway uses this). */
export type LiveBus = EventBus & {
	subscribeTransient(events: EventName[], handler: EventHandler): Promise<void>;
};

const LOCAL_BUS = Symbol.for('pecsipark.local-bus');

/**
 * Connects to the bus named by the URL: `memory` gives the process-wide LocalBus (for `bun run local`), anything
 * else is a RabbitMQ URL.
 */
export async function connectBus(url: string): Promise<LiveBus> {
	if (url === 'memory') {
		const global = globalThis as { [LOCAL_BUS]?: LocalBus };
		return (global[LOCAL_BUS] ??= new LocalBus());
	}
	return RabbitBus.connect(url);
}

/**
 * RabbitMQ implementation: one topic exchange, a durable queue per consuming service, persistent messages and
 * manual acknowledgements. When the broker connection drops the process exits, and Docker restarts it.
 */
export class RabbitBus implements EventBus {
	private constructor(
		private readonly connection: amqp.ChannelModel,
		private readonly channel: amqp.Channel
	) {}

	static async connect(url: string, { attempts = 30, delayMs = 2000 } = {}): Promise<RabbitBus> {
		let lastError: unknown;
		for (let i = 1; i <= attempts; i++) {
			try {
				const connection = await amqp.connect(url);
				const channel = await connection.createChannel();
				await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
				await channel.prefetch(50);
				connection.on('close', () => {
					log.error('RabbitMQ connection closed, exiting so the container restarts');
					process.exit(1);
				});
				log.info('connected to RabbitMQ');
				return new RabbitBus(connection, channel);
			} catch (error) {
				lastError = error;
				log.warn(`RabbitMQ not reachable (attempt ${i}/${attempts}), retrying in ${delayMs} ms`);
				await Bun.sleep(delayMs);
			}
		}
		throw lastError;
	}

	async publish<N extends EventName>(name: N, payload: EventPayload<N>): Promise<void> {
		const valid = parseEvent(name, payload);
		this.channel.publish(EXCHANGE, name, Buffer.from(JSON.stringify(valid)), {
			persistent: true,
			contentType: 'application/json',
			timestamp: Date.now()
		});
	}

	async subscribe(queue: string, events: EventName[], handler: EventHandler): Promise<void> {
		await this.channel.assertQueue(queue, { durable: true });
		for (const name of events) await this.channel.bindQueue(queue, EXCHANGE, name);
		await this.channel.consume(queue, async (msg) => {
			if (!msg) return;
			const name = msg.fields.routingKey as EventName;
			try {
				const payload = parseEvent(name, JSON.parse(msg.content.toString()));
				await handler(name, payload);
				this.channel.ack(msg);
			} catch (error) {
				// A message that cannot be handled is dropped instead of being redelivered forever.
				log.error(`failed to handle ${name} on ${queue}`, error);
				this.channel.nack(msg, false, false);
			}
		});
	}

	/** A queue that exists only while this process is connected (used by the gateway's live stream). */
	async subscribeTransient(events: EventName[], handler: EventHandler): Promise<void> {
		const { queue } = await this.channel.assertQueue('', { exclusive: true, autoDelete: true });
		for (const name of events) await this.channel.bindQueue(queue, EXCHANGE, name);
		await this.channel.consume(
			queue,
			async (msg) => {
				if (!msg) return;
				try {
					const name = msg.fields.routingKey as EventName;
					await handler(name, parseEvent(name, JSON.parse(msg.content.toString())));
				} catch (error) {
					log.error('failed to handle live event', error);
				}
			},
			{ noAck: true }
		);
	}

	async close(): Promise<void> {
		this.connection.removeAllListeners('close');
		await this.channel.close().catch(() => {});
		await this.connection.close().catch(() => {});
	}
}

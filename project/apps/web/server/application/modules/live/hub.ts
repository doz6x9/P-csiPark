import type { AlertCreated, CarParkChanged, OccupancyUpdated } from '@pecsipark/contracts';

export type LiveEvent =
	| { type: 'occupancy'; data: OccupancyUpdated }
	| { type: 'carpark'; data: CarParkChanged }
	| { type: 'alert'; data: AlertCreated };

type Client = { userId: string | null; send: (chunk: string) => void };

/** Formats one Server-Sent Event. */
export function sseMessage(event: string, data: unknown): string {
	return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * Fans the live events out to the connected browsers. Car-park events go to everyone; an alert only goes to the
 * streams of the user it belongs to.
 */
export class LiveHub {
	private clients = new Set<Client>();

	get size() {
		return this.clients.size;
	}

	add(userId: string | null, send: (chunk: string) => void): () => void {
		const client = { userId, send };
		this.clients.add(client);
		return () => this.clients.delete(client);
	}

	publish(event: LiveEvent) {
		const message = sseMessage(event.type, event.data);
		for (const client of this.clients) {
			if (event.type === 'alert' && client.userId !== event.data.userId) continue;
			try {
				client.send(message);
			} catch {
				this.clients.delete(client);
			}
		}
	}

	/** A comment line keeps proxies from closing an idle stream. */
	heartbeat() {
		for (const client of this.clients) {
			try {
				client.send(': ping\n\n');
			} catch {
				this.clients.delete(client);
			}
		}
	}
}

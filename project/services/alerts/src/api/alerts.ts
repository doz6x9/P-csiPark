import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '../layers';
import { UnknownCarPark } from '../modules/alerts';

// The userId comes from the gateway, which signs users in; the service is only reachable on the internal network.
const userId = z.string().min(1).max(64);

export const watchesApi = defineApi((_runtime, modules) => ({
	list: rpc.zod({ userId }).query(async ({ userId }) => modules.alerts.listWatches(userId)),

	add: rpc
		.zod({ userId, carParkId: z.string().min(1).max(64), kind: z.enum(['free_again', 'almost_full']) })
		.command(async ({ userId, carParkId, kind }) => {
			try {
				return await modules.alerts.addWatch(userId, carParkId, kind);
			} catch (error) {
				if (error instanceof UnknownCarPark) return rpc.error.make('NOT_FOUND', error.message);
				throw error;
			}
		}),

	remove: rpc
		.zod({ userId, watchId: z.string().min(1).max(64) })
		.command(async ({ userId, watchId }) => modules.alerts.removeWatch(userId, watchId))
}));

export const alertsApi = defineApi((_runtime, modules) => ({
	list: rpc
		.zod({ userId, limit: z.number().int().min(1).max(100).optional() })
		.query(async ({ userId, limit }) => modules.alerts.listAlerts(userId, limit ?? 30)),

	unreadCount: rpc.zod({ userId }).query(async ({ userId }) => ({ unread: await modules.alerts.unreadCount(userId) })),

	/** Marks the given alerts (or all of them) as read. */
	markRead: rpc
		.zod({ userId, alertIds: z.array(z.string().min(1)).max(100).optional() })
		.command(async ({ userId, alertIds }) => modules.alerts.markRead(userId, alertIds ?? null))
}));

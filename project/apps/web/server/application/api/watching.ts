import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '#server/application/layers';
import { forward } from '#server/lib/api/forward';

/** The signed-in user's watches and alerts; the user id always comes from the session, never from the browser. */
export const watchingApi = defineApi((_config, modules, apiSupport) => {
	const alerts = () => modules.gateway.clients().alerts();
	const userId = (ctx: Parameters<typeof apiSupport.guards.getRequiredActor>[0]) =>
		apiSupport.guards.getRequiredActor(ctx).user.id;

	return {
		watches: rpc.query(async (_args, ctx) => forward('alerts', () => alerts().watches.list.$query({ userId: userId(ctx) }))),

		watch: rpc
			.zod({ carParkId: z.string().min(1).max(64), kind: z.enum(['free_again', 'almost_full']) })
			.command(async (args, ctx) => forward('alerts', () => alerts().watches.add.$command({ ...args, userId: userId(ctx) }))),

		unwatch: rpc
			.zod({ watchId: z.string().min(1).max(64) })
			.command(async ({ watchId }, ctx) =>
				forward('alerts', () => alerts().watches.remove.$command({ watchId, userId: userId(ctx) }))
			),

		alerts: rpc.query(async (_args, ctx) => forward('alerts', () => alerts().alerts.list.$query({ userId: userId(ctx) }))),

		unreadCount: rpc.query(async (_args, ctx) =>
			forward('alerts', () => alerts().alerts.unreadCount.$query({ userId: userId(ctx) }))
		),

		markRead: rpc
			.zod({ alertIds: z.array(z.string().min(1)).max(100).optional() })
			.command(async ({ alertIds }, ctx) =>
				forward('alerts', () => alerts().alerts.markRead.$command({ alertIds, userId: userId(ctx) }))
			)
	};
});

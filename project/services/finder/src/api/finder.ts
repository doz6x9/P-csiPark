import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '../layers';

export const finderApi = defineApi((_runtime, modules) => ({
	/** Ranked car parks for a starting point (default: the MIK main building) and an arrival time in minutes. */
	recommend: rpc
		.zod({
			from: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).optional(),
			etaMinutes: z.number().int().min(0).max(120).optional()
		})
		.query(async ({ from, etaMinutes }) => modules.finder.recommend(from, etaMinutes ?? 0)),

	/** The trend (filling / emptying / steady) of every car park. */
	trends: rpc.query(async () => modules.finder.trends()),

	/** Occupancy history for the charts; without carParkId it is the sum of all car parks. */
	history: rpc
		.zod({
			carParkId: z.string().min(1).max(64).optional(),
			hours: z.number().min(1).max(168).optional(),
			bucketMinutes: z.number().int().min(1).max(120).optional()
		})
		.query(async ({ carParkId, hours, bucketMinutes }) =>
			modules.finder.history(carParkId ?? null, hours ?? 12, bucketMinutes ?? 10)
		)
}));

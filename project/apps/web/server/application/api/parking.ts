import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '#server/application/layers';
import { forward } from '#server/lib/api/forward';

/** Public parking data: anyone can browse the car parks and ask for a recommendation, without an account. */
export const parkingApi = defineApi((_config, modules) => {
	const clients = () => modules.gateway.clients();
	return {
		carParks: rpc.query(async () => forward('carPark', () => clients().carPark().carParks.list.$query({}))),

		trends: rpc.query(async () => forward('finder', () => clients().finder().finder.trends.$query({}))),

		recommend: rpc
			.zod({
				from: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).optional(),
				etaMinutes: z.number().int().min(0).max(120).optional()
			})
			.query(async (args) => forward('finder', () => clients().finder().finder.recommend.$query(args)))
	};
});

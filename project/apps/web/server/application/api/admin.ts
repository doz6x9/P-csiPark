import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '#server/application/layers';
import { forward } from '#server/lib/api/forward';

/** Admin tools: editing car parks, the occupancy chart and the traffic simulator. */
export const adminApi = defineApi((_config, modules) => {
	const clients = () => modules.gateway.clients();
	return {
		updateCarPark: rpc
			.zod({
				id: z.string().min(1).max(64),
				name: z.string().trim().min(2).max(80).optional(),
				capacity: z.number().int().min(1).max(2000).optional(),
				closed: z.boolean().optional()
			})
			.command(async (args) => forward('carPark', () => clients().carPark().carParks.update.$command(args))),

		history: rpc
			.zod({ carParkId: z.string().min(1).max(64).optional(), hours: z.number().min(1).max(168).optional() })
			.query(async (args) => forward('finder', () => clients().finder().finder.history.$query(args))),

		simulator: rpc.query(async () => forward('simulator', () => clients().simulator().simulator.status.$query({}))),

		setSimulatorSpeed: rpc
			.zod({ speed: z.number().min(0).max(600) })
			.command(async (args) => forward('simulator', () => clients().simulator().simulator.setSpeed.$command(args))),

		setSimulatorHour: rpc
			.zod({ hour: z.number().min(0).max(23.99) })
			.command(async (args) => forward('simulator', () => clients().simulator().simulator.setHour.$command(args)))
	};
});

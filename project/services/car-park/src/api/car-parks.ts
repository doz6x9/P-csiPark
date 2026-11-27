import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '../layers';
import { CarParkNotFound } from '../modules/car-parks';

const idSchema = z.string().min(1).max(64);

export const carParksApi = defineApi((_runtime, modules) => {
	return {
		/** Every car park with its live occupancy. */
		list: rpc.query(async () => modules.carParks.list()),

		get: rpc.zod({ id: idSchema }).query(async ({ id }) => {
			try {
				return modules.carParks.get(id);
			} catch (error) {
				if (error instanceof CarParkNotFound) return rpc.error.make('NOT_FOUND', error.message);
				throw error;
			}
		}),

		/** Admin change: capacity, name, or closing / reopening. The gateway checks the admin role before calling it. */
		update: rpc
			.zod({
				id: idSchema,
				name: z.string().trim().min(2).max(80).optional(),
				capacity: z.number().int().min(1).max(2000).optional(),
				closed: z.boolean().optional()
			})
			.command(async ({ id, ...changes }) => {
				try {
					return await modules.carParks.update(id, changes);
				} catch (error) {
					if (error instanceof CarParkNotFound) return rpc.error.make('NOT_FOUND', error.message);
					throw error;
				}
			})
	};
});

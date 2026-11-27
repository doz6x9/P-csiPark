import { rpc } from '@atom-forge/rpc';
import { z } from 'zod';
import { defineApi } from '../layers';

export const simulatorApi = defineApi((_runtime, modules) => ({
	status: rpc.query(async () => modules.simulator.status()),

	/** 0 pauses the traffic, 1 is real time, 60 makes one real second a simulated minute. */
	setSpeed: rpc.zod({ speed: z.number().min(0).max(600) }).command(async ({ speed }) => {
		modules.simulator.setSpeed(speed);
		return modules.simulator.status();
	}),

	/** Jumps the simulated clock to an hour of the current day, for example 7.5 for the morning rush. */
	setHour: rpc.zod({ hour: z.number().min(0).max(23.99) }).command(async ({ hour }) => {
		modules.simulator.setHour(hour);
		return modules.simulator.status();
	})
}));

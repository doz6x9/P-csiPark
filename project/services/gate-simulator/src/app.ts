import { createHandler } from '@atom-forge/rpc';
import type { Runtime } from './layers';
import { createModules } from './modules';
import { createApi } from './api';

export function createApp(runtime: Runtime) {
	const modules = createModules(runtime);
	const api = createApi(runtime, modules);
	const rpcHandler = createHandler(api, '/rpc');

	async function start({ timer = true } = {}) {
		await runtime.bus.subscribe('gate-simulator.car-parks', ['carpark.changed', 'occupancy.updated'], (name, payload) => {
			if (name === 'carpark.changed') modules.simulator.onCarParkChanged(payload as never);
			else modules.simulator.onOccupancyUpdated(payload as never);
		});
		await runtime.bus.publish('sync.requested', { service: 'gate-simulator', at: runtime.now().toISOString() });
		if (timer) modules.simulator.startTimer();
	}

	return { modules, api, rpcHandler, start };
}

export type App = ReturnType<typeof createApp>;

import { createHandler } from '@atom-forge/rpc';
import type { Runtime } from './layers';
import { createModules } from './modules';
import { createApi } from './api';

export function createApp(runtime: Runtime) {
	const modules = createModules(runtime);
	const api = createApi(runtime, modules);
	const rpcHandler = createHandler(api, '/rpc');

	async function start() {
		await runtime.bus.subscribe('alerts.car-parks', ['carpark.changed', 'occupancy.updated'], async (name, payload) => {
			if (name === 'carpark.changed') modules.alerts.onCarParkChanged(payload as never);
			else await modules.alerts.onOccupancyUpdated(payload as never);
		});
		await runtime.bus.publish('sync.requested', { service: 'alerts', at: runtime.now().toISOString() });
	}

	return { modules, api, rpcHandler, start };
}

export type App = ReturnType<typeof createApp>;

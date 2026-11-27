import { createHandler } from '@atom-forge/rpc';
import type { EventPayload } from '@pecsipark/contracts';
import type { Runtime } from './layers';
import { createModules } from './modules';
import { createApi } from './api';

/** Assembles the service: Runtime → Modules → Api, the RPC handler, and the event subscriptions. */
export function createApp(runtime: Runtime) {
	const modules = createModules(runtime);
	const api = createApi(runtime, modules);
	const rpcHandler = createHandler(api, '/rpc');

	async function start() {
		await modules.carParks.seed();
		await modules.carParks.load();
		await runtime.bus.subscribe('car-park.gate-events', ['gate.entered', 'gate.exited'], async (name, payload) => {
			const { carParkId } = payload as EventPayload<'gate.entered'>;
			await modules.carParks.handleGate(carParkId, name === 'gate.entered' ? 'entered' : 'exited');
		});
		// A consumer that starts later (or lost its read model) asks for the full state again.
		await runtime.bus.subscribe('car-park.sync-requests', ['sync.requested'], async () => {
			await modules.carParks.announceAll();
		});
		await modules.carParks.announceAll();
	}

	return { modules, api, rpcHandler, start };
}

export type App = ReturnType<typeof createApp>;

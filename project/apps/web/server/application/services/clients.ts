import { createClient } from '@atom-forge/rpc';
import type { Api as AlertsApi } from '@pecsipark/alerts/api';
import type { Api as CarParkApi } from '@pecsipark/car-park/api';
import type { Api as FinderApi } from '@pecsipark/finder/api';
import type { Api as SimulatorApi } from '@pecsipark/gate-simulator/api';
import { defineService } from '../layers';

export type ClientsConfig = {
	services: {
		carPark: string;
		simulator: string;
		finder: string;
		alerts: string;
	};
};

/**
 * Typed RPC clients of the microservices. Only the API *types* are imported from the services, so no service code is
 * bundled into the gateway. Each is a function on purpose (Laminar's PublicLayer keeps function types intact).
 */
export const clientsService = defineService((config) => {
	const [carPark] = createClient<CarParkApi>(`${config.services.carPark}/rpc`);
	const [simulator] = createClient<SimulatorApi>(`${config.services.simulator}/rpc`);
	const [finder] = createClient<FinderApi>(`${config.services.finder}/rpc`);
	const [alerts] = createClient<AlertsApi>(`${config.services.alerts}/rpc`);
	return {
		carPark: () => carPark,
		simulator: () => simulator,
		finder: () => finder,
		alerts: () => alerts
	};
});

import type { Unit } from '@atom-forge/laminar';
import { apiCreatorFactory } from '../layers';
import { alertsApi, watchesApi } from './alerts';

export type Api = {
	watches: Unit<typeof watchesApi>;
	alerts: Unit<typeof alertsApi>;
};

export const createApi = apiCreatorFactory({
	watches: watchesApi,
	alerts: alertsApi
});

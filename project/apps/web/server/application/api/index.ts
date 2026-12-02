import { rpc } from '@atom-forge/rpc';
import type { Unit } from '@atom-forge/laminar';
import { apiCreatorFactory } from '#server/application/layers';
import { systemApi } from './system';
import { authApi } from './auth';
import { parkingApi } from './parking';
import { watchingApi } from './watching';
import { adminApi } from './admin';

export type Api = {
	system: Unit<typeof systemApi>;
	auth: Unit<typeof authApi>;
	parking: Unit<typeof parkingApi>;
	watching: Unit<typeof watchingApi>;
	admin: Unit<typeof adminApi>;
};

export const createApi = apiCreatorFactory(
	{
		system: systemApi,
		auth: authApi,
		parking: parkingApi,
		watching: watchingApi,
		admin: adminApi
	},
	{
		assemble: (api, _config, _modules, apiSupport) => {
			rpc.middleware(apiSupport.session.sessionMiddleware).on(api);
			rpc.middleware(apiSupport.middlewares.authRequiredMiddleware).on(api.watching);
			rpc.middleware(apiSupport.middlewares.requireAdminMiddleware).on(api.admin);
		}
	}
);

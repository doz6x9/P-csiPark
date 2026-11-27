import type { Unit } from '@atom-forge/laminar';
import { apiCreatorFactory } from '../layers';
import { simulatorApi } from './simulator';

export type Api = {
	simulator: Unit<typeof simulatorApi>;
};

export const createApi = apiCreatorFactory({
	simulator: simulatorApi
});

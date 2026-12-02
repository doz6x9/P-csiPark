import type { Unit } from '@atom-forge/laminar';
import { apiCreatorFactory } from '../layers';
import { finderApi } from './finder';

export type Api = {
	finder: Unit<typeof finderApi>;
};

export const createApi = apiCreatorFactory({
	finder: finderApi
});

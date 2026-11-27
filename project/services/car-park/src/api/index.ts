import type { Unit } from '@atom-forge/laminar';
import { apiCreatorFactory } from '../layers';
import { carParksApi } from './car-parks';

export type Api = {
	carParks: Unit<typeof carParksApi>;
};

export const createApi = apiCreatorFactory({
	carParks: carParksApi
});

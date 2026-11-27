import type { Unit } from '@atom-forge/laminar';
import { moduleCreatorFactory } from '../layers';
import { carParksModule } from './car-parks';

export type Modules = {
	carParks: Unit<typeof carParksModule>;
};

export const createModules = moduleCreatorFactory({
	carParks: carParksModule
});

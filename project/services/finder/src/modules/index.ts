import type { Unit } from '@atom-forge/laminar';
import { moduleCreatorFactory } from '../layers';
import { finderModule } from './finder';

export type Modules = {
	finder: Unit<typeof finderModule>;
};

export const createModules = moduleCreatorFactory({
	finder: finderModule
});

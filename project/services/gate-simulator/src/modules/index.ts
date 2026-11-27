import type { Unit } from '@atom-forge/laminar';
import { moduleCreatorFactory } from '../layers';
import { simulatorModule } from './simulator';

export type Modules = {
	simulator: Unit<typeof simulatorModule>;
};

export const createModules = moduleCreatorFactory({
	simulator: simulatorModule
});

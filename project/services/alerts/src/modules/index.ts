import type { Unit } from '@atom-forge/laminar';
import { moduleCreatorFactory } from '../layers';
import { alertsModule } from './alerts';

export type Modules = {
	alerts: Unit<typeof alertsModule>;
};

export const createModules = moduleCreatorFactory({
	alerts: alertsModule
});

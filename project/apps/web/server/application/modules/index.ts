import type { Unit } from '@atom-forge/laminar';
import { moduleCreatorFactory } from '../layers';
import { actorModule } from './user/actor';
import { usersModule } from './user/users';
import { liveModule } from './live/live';
import { gatewayModule } from './gateway';

export type Modules = {
	actor: Unit<typeof actorModule>;
	users: Unit<typeof usersModule>;
	live: Unit<typeof liveModule>;
	gateway: Unit<typeof gatewayModule>;
};

export const createModules = moduleCreatorFactory({
	actor: actorModule,
	users: usersModule,
	live: liveModule,
	gateway: gatewayModule
});

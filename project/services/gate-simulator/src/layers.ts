import { type FromLayer, type Layer, makeLayer, type PublicLayer } from '@atom-forge/laminar';
import type { EventBus } from '@pecsipark/service-kit';
import type { Config } from './config';
import type { Modules } from './modules';
import type { Api } from './api';

export type Runtime = {
	config: Config;
	bus: EventBus;
	/** The real clock; the simulated clock is derived from it. */
	now: () => Date;
	/** Random numbers in [0, 1); seeded in the tests. */
	random: () => number;
};

// Layer order: Runtime → Modules → Api.
type ModulesLayer = Layer<[Runtime], Modules, [Runtime, Modules]>;
export const modulesLayer: ModulesLayer = makeLayer<FromLayer<ModulesLayer>>(([runtime], self) => [runtime, self]);

type ApiLayer = Layer<[Runtime, Modules], Api, [Runtime, PublicLayer<Modules>]>;
export const apiLayer: ApiLayer = makeLayer<FromLayer<ApiLayer>>(([runtime, modules]) => [
	runtime,
	modules as PublicLayer<Modules>
]);

export const [defineModule, moduleCreatorFactory] = modulesLayer;
export const [defineApi, apiCreatorFactory] = apiLayer;

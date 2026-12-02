import { type FromLayer, type Layer, makeLayer, type PublicLayer } from '@atom-forge/laminar';
import type { EventBus } from '@pecsipark/service-kit';
import type { Config } from './config';
import type { Db } from './db';
import type { Modules } from './modules';
import type { Api } from './api';

/** What the service runs on: configuration plus the opened infrastructure handles. */
export type Runtime = {
	config: Config;
	/** A function on purpose: Laminar's PublicLayer would erase the generic Prisma 8 method types of an object. */
	db: () => Db;
	bus: EventBus;
	now: () => Date;
};

// Layer order: Runtime → Modules → Api. A layer only sees the ones below it.
type ModulesLayer = Layer<[Runtime], Modules, [Runtime, Modules]>;
export const modulesLayer: ModulesLayer = makeLayer<FromLayer<ModulesLayer>>(([runtime], self) => [runtime, self]);

type ApiLayer = Layer<[Runtime, Modules], Api, [Runtime, PublicLayer<Modules>]>;
export const apiLayer: ApiLayer = makeLayer<FromLayer<ApiLayer>>(([runtime, modules]) => [
	runtime,
	modules as PublicLayer<Modules>
]);

export const [defineModule, moduleCreatorFactory] = modulesLayer;
export const [defineApi, apiCreatorFactory] = apiLayer;

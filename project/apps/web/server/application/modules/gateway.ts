import { defineModule } from '../layers';

/** Gives the API layer the microservice clients (the API layer cannot see the Services layer directly). */
export const gatewayModule = defineModule((_config, services) => ({
	clients: () => services.clients
}));

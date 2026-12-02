import type { Unit } from '@atom-forge/laminar';
import { serviceCreatorFactory } from '../layers';
import { prismaService } from './prisma';
import { clientsService } from './clients';
import { busService } from './bus';

export type Services = {
	prisma: Unit<typeof prismaService>;
	clients: Unit<typeof clientsService>;
	bus: Unit<typeof busService>;
};

export const createServices = serviceCreatorFactory({
	prisma: prismaService,
	clients: clientsService,
	bus: busService
});

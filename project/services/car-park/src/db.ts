import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from '../prisma/contract.d';
import contractJson from '../prisma/contract.json' with { type: 'json' };

export const contract = contractFromJson<Contract>(contractJson);

/** Opens the Prisma 8 client of the Car Park database. */
export function createDb(url: string) {
	return postgres({ contract, url });
}

export type Db = ReturnType<typeof createDb>;

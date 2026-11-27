import { describe, expect, test } from 'bun:test';
import { createHandler, rpc } from '@atom-forge/rpc';
import { createFetchHandler } from '../src';

const api = { ping: rpc.query(async () => 'pong') };

describe('createFetchHandler', () => {
	const fetch = createFetchHandler({ name: 'demo', rpc: createHandler(api, '/rpc'), health: () => ({ db: 'up' }) });

	test('answers /health', async () => {
		const res = await fetch(new Request('http://localhost/health'));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, service: 'demo', db: 'up' });
	});

	test('reports an unhealthy dependency with 503', async () => {
		const failing = createFetchHandler({
			name: 'demo',
			rpc: createHandler(api, '/rpc'),
			health: () => {
				throw new Error('db down');
			}
		});
		const res = await failing(new Request('http://localhost/health'));
		expect(res.status).toBe(503);
	});

	test('returns 404 for unknown paths', async () => {
		const res = await fetch(new Request('http://localhost/nope'));
		expect(res.status).toBe(404);
	});
});

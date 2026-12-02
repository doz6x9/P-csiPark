import { describe, expect, test } from 'bun:test';
import { forward } from '#server/lib/api/forward';

/** A stand-in for an @atom-forge/rpc client response. */
function response(status: string, result: unknown) {
	return { isOK: () => status === 'OK', status, getResult: () => result, result };
}

/** rpc.error.make returns an error marker: read its code and message whatever its exact shape. */
function describeError(value: unknown) {
	const json = JSON.stringify(value);
	return json;
}

describe('forward', () => {
	test('passes a successful result through unchanged', async () => {
		const value = await forward('carPark', async () => response('OK', [{ id: 'mik-main' }]));
		expect(value).toEqual([{ id: 'mik-main' }]);
	});

	test('a thrown call becomes SERVICE_UNAVAILABLE naming the service', async () => {
		const value = await forward('finder', async () => {
			throw new Error('ECONNREFUSED');
		});
		const text = describeError(value);
		expect(text).toContain('SERVICE_UNAVAILABLE');
		expect(text).toContain('finder service is not reachable');
	});

	test('network and HTTP errors also become SERVICE_UNAVAILABLE', async () => {
		for (const status of ['NETWORK_ERROR', 'HTTP:502']) {
			const text = describeError(await forward('alerts', async () => response(status, undefined)));
			expect(text).toContain('SERVICE_UNAVAILABLE');
			expect(text).toContain('alerts service');
		}
	});

	test("keeps the service's own error code and message", async () => {
		const text = describeError(
			await forward('carPark', async () => response('NOT_FOUND', { message: 'No car park with this id.' }))
		);
		expect(text).toContain('NOT_FOUND');
		expect(text).toContain('No car park with this id.');
	});

	test('falls back to a generic message when the service sent none', async () => {
		const text = describeError(await forward('simulator', async () => response('INVALID_ARGUMENT', undefined)));
		expect(text).toContain('INVALID_ARGUMENT');
		expect(text).toContain('could not be completed');
	});
});

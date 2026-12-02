import { rpc } from '@atom-forge/rpc';

type ServiceResponse<T> = {
	isOK(): boolean;
	status: string;
	getResult(): unknown;
	result?: unknown;
};

const serviceNames: Record<string, string> = {
	carPark: 'car park',
	finder: 'finder',
	alerts: 'alerts',
	simulator: 'simulator'
};

/**
 * Passes a microservice's answer on to the browser: the result when it succeeded, otherwise the same error code with
 * a readable message. A service that cannot be reached becomes SERVICE_UNAVAILABLE.
 */
export async function forward<T>(service: keyof typeof serviceNames, call: () => Promise<ServiceResponse<T>>) {
	let res: ServiceResponse<T>;
	try {
		res = await call();
	} catch {
		return rpc.error.make('SERVICE_UNAVAILABLE', `The ${serviceNames[service]} service is not reachable right now.`);
	}
	if (res.isOK()) return res.getResult() as T;
	if (res.status === 'NETWORK_ERROR' || res.status.startsWith('HTTP:')) {
		return rpc.error.make('SERVICE_UNAVAILABLE', `The ${serviceNames[service]} service is not reachable right now.`);
	}
	const result = res.getResult() as { message?: string; issues?: unknown } | undefined;
	return rpc.error.make(res.status, result?.message ?? 'The request could not be completed.', result);
}

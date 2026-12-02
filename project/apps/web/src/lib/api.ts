import { clientLogger, createClient } from '@atom-forge/rpc';
import type { Api } from '#server/application/api/index';

// The typed RPC client: every call from the browser goes through it (/rpc).
export const [api, apiConfig] = createClient<Api>('/rpc');
if (import.meta.env.DEV) apiConfig.$ = clientLogger('/rpc');

type RpcLikeResult = {
	isOK: () => boolean;
	isError: (code?: string) => boolean;
	status?: string;
	result?: unknown;
	error?: unknown;
};

const fallbackMessages: Record<string, string> = {
	INVALID_ARGUMENT: 'Check the data you entered.',
	PERMISSION_DENIED: 'You are not allowed to do this.',
	INTERNAL_ERROR: 'Something went wrong on the server. Please try again.',
	NETWORK_ERROR: 'Could not reach the server. Check your connection.',
	SERVICE_UNAVAILABLE: 'A part of PécsiPark is not reachable right now. Please try again soon.',
	NOT_FOUND: 'Not found.'
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function readMessage(value: unknown): string | null {
	if (!isRecord(value)) return null;
	const message = value.message;
	return typeof message === 'string' && message.trim().length > 0 ? message : null;
}

function humanizeCode(code: string | undefined): string | null {
	if (!code || code === 'OK') return null;
	if (fallbackMessages[code]) return fallbackMessages[code];
	if (code.startsWith('HTTP:')) {
		const status = code.slice(5);
		if (status === '401') return 'Please sign in again.';
		if (status === '403') return fallbackMessages.PERMISSION_DENIED!;
		if (status === '404') return 'Not found.';
		return 'The request could not be completed.';
	}
	return null;
}

/** The readable message of a failed RPC result. */
export function getRpcErrorMessage(res: RpcLikeResult | unknown, fallback = 'The request could not be completed.'): string {
	if (!isRecord(res)) return fallback;
	const code = typeof res.status === 'string' ? res.status : undefined;
	const resultMessage = readMessage(res.result);
	if (resultMessage && resultMessage !== code) return resultMessage;
	// rejected by a zod schema: the first issue's message
	const issues = isRecord(res.result) ? res.result.issues : null;
	if (Array.isArray(issues) && issues.length) {
		const first = readMessage(issues[0]);
		if (first) return first;
	}
	const errorMessage = readMessage(res.error);
	if (errorMessage && errorMessage !== code) return errorMessage;
	return humanizeCode(code) ?? fallback;
}

/** The message of a caught exception (network failure and the like). */
export function getCaughtErrorMessage(error: unknown, fallback = 'The request could not be completed.'): string {
	const message = readMessage(error);
	if (message) return message;
	if (error instanceof TypeError) return fallbackMessages.NETWORK_ERROR!;
	return fallback;
}

/** Field errors of a zod rejection, keyed by the first path segment (for forms). */
export function getFieldErrors(res: RpcLikeResult): Record<string, string> {
	const issues = isRecord(res.result) ? res.result.issues : null;
	const errors: Record<string, string> = {};
	if (!Array.isArray(issues)) return errors;
	for (const issue of issues) {
		if (!isRecord(issue) || !Array.isArray(issue.path)) continue;
		const key = String(issue.path[0] ?? '');
		const message = readMessage(issue);
		if (key && message && !errors[key]) errors[key] = message;
	}
	return errors;
}

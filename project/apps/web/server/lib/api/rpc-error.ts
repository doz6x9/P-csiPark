import { rpc } from '@atom-forge/rpc';
import type { ModuleError } from '../module/module-error';

const defaultMessages: Record<string, string> = {
	PERMISSION_DENIED: 'You are not allowed to do this.',
	USER_NOT_FOUND: 'The user does not exist.',
	NOT_FOUND: 'Not found.',
	EMAIL_TAKEN: 'An account with this e-mail already exists.',
	INVALID_CREDENTIALS: 'Wrong e-mail or password.'
};

export function moduleErrorToRpc(
	error: ModuleError,
	messages: Record<string, string> = {},
	fallback = 'The request could not be completed.'
) {
	const message = messages[error.code] ?? defaultMessages[error.code] ?? fallback;
	if (error.is('PERMISSION_DENIED')) return rpc.error.permissionDenied({ message });
	return rpc.error.make(error.code, message);
}

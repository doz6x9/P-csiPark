import { z } from 'zod';

/**
 * Zod with short English messages written to stand under a labelled field. Every schema in `shared/schemas` imports
 * `z` from here, so the messages are the same on the server (RPC handlers) and in the browser (forms).
 */
z.config({
	customError: (issue) => {
		const missing =
			issue.input === undefined || issue.input === null || (typeof issue.input === 'string' && !issue.input.trim());
		switch (issue.code) {
			case 'invalid_type':
				if (missing) return 'This field is required.';
				if (issue.expected === 'number' || issue.expected === 'int') return 'Enter a number.';
				return 'Invalid value.';
			case 'too_small': {
				const min = Number(issue.minimum);
				if (issue.origin === 'string') return min <= 1 ? 'This field is required.' : `Use at least ${min} characters.`;
				return `Must be at least ${min}.`;
			}
			case 'too_big': {
				const max = Number(issue.maximum);
				if (issue.origin === 'string') return `Use at most ${max} characters.`;
				return `Must be at most ${max}.`;
			}
			case 'invalid_format':
				if (issue.format === 'email') return 'Enter a valid e-mail address.';
				return 'Invalid format.';
			case 'invalid_value':
				return 'Choose one of the options.';
			default:
				return 'Invalid value.';
		}
	}
});

export { z };

/** Required text, trimmed; `required` is the message when it is left empty. */
export const requiredText = (max: number, required = 'This field is required.') =>
	z.string().trim().min(1, required).max(max);

/** Arguments of a call that takes none. */
export const EmptySchema = z.object({});

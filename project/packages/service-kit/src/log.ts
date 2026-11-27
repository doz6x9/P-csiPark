const service = process.env['SERVICE_NAME'] ?? 'service';

function line(level: string, message: string, extra?: unknown) {
	const time = new Date().toISOString();
	const tail = extra instanceof Error ? ` ${extra.stack ?? extra.message}` : extra !== undefined ? ` ${JSON.stringify(extra)}` : '';
	return `${time} ${level.padEnd(5)} [${service}] ${message}${tail}`;
}

/** A tiny structured-enough logger; quiet while the tests run. */
export const log = {
	info: (message: string, extra?: unknown) => {
		if (process.env['NODE_ENV'] !== 'test') console.log(line('INFO', message, extra));
	},
	warn: (message: string, extra?: unknown) => {
		if (process.env['NODE_ENV'] !== 'test') console.warn(line('WARN', message, extra));
	},
	error: (message: string, extra?: unknown) => {
		if (process.env['NODE_ENV'] !== 'test') console.error(line('ERROR', message, extra));
	}
};

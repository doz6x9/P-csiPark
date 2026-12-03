import { log } from './log';

/** Runs the cleanup once on SIGINT/SIGTERM (docker compose stop), then exits. */
export function onShutdown(cleanup: () => Promise<void>) {
	let stopping = false;
	const stop = async (signal: string) => {
		if (stopping) return;
		stopping = true;
		log.info(`${signal} received, shutting down`);
		try {
			await cleanup();
		} finally {
			process.exit(0);
		}
	};
	process.on('SIGINT', () => void stop('SIGINT'));
	process.on('SIGTERM', () => void stop('SIGTERM'));
}

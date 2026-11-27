import { log } from './log';

const cleanups: (() => Promise<void>)[] = [];
let stopping = false;

async function stop(signal: string) {
	if (stopping) return;
	stopping = true;
	log.info(`${signal} received, shutting down`);
	// Newest first: what started last stops first (in `bun run local` the embedded database stops last).
	for (const cleanup of cleanups.toReversed()) {
		try {
			await cleanup();
		} catch (error) {
			log.error('cleanup failed', error);
		}
	}
	process.exit(0);
}

/**
 * Runs the cleanup on SIGINT/SIGTERM (Ctrl+C, docker compose stop), then exits. Several parts of one process can
 * register a cleanup; each runs once.
 */
export function onShutdown(cleanup: () => Promise<void>) {
	if (cleanups.length === 0) {
		process.on('SIGINT', () => void stop('SIGINT'));
		process.on('SIGTERM', () => void stop('SIGTERM'));
	}
	cleanups.push(cleanup);
}

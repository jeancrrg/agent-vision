import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { CollectorError, logError } from './log';
import { isHookName } from './normalize';
import { runCollector } from './run';

const WATCHDOG_MS: number = 4200;
const LOG_DEADLINE_MS: number = 300;

const hook: string | undefined = process.argv[2];
const folder: string = dirname(resolve(process.argv[1] ?? fileURLToPath(import.meta.url)));
let aborting: boolean = false;

function quit(): void {
	process.exit(0);
}

function abort(code: string): void {
	if (aborting) {
		return;
	}
	aborting = true;
	setTimeout(quit, LOG_DEADLINE_MS);
	void logError(
		folder,
		Date.now(),
		isHookName(hook) ? hook : '-',
		new CollectorError(code),
	).finally(quit);
}

async function readStdin(): Promise<string> {
	const chunks: string[] = [];
	process.stdin.setEncoding('utf8');
	for await (const chunk of process.stdin) {
		chunks.push(String(chunk));
	}
	return chunks.join('');
}

process.on('uncaughtException', (): void => abort('uncaught-exception'));
process.on('unhandledRejection', (): void => abort('unhandled-rejection'));
const remainingMs: number = Math.max(0, WATCHDOG_MS - process.uptime() * 1000);
setTimeout((): void => abort('timeout'), remainingMs).unref();

void runCollector({ hook, readInput: readStdin, folder, home: homedir() }).finally((): void => {
	if (!aborting) {
		quit();
	}
});

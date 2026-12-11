import { appendFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isPlainTarget, resolveContained, resolveRoot } from './paths';

const LOG_FILE: string = 'collector-errors.log';
const LOG_LIMIT_BYTES: number = 1024 * 1024;
const SAFE_CODE: RegExp = /^[A-Za-z0-9_]{1,64}$/;

export class CollectorError extends Error {
	readonly code: string;

	constructor(code: string) {
		super(code);
		this.code = code;
	}
}

function describeError(error: unknown): string {
	if (error instanceof CollectorError) {
		return error.code;
	}
	if (!(error instanceof Error)) {
		return 'unknown';
	}
	const code: unknown = 'code' in error ? error.code : undefined;
	return typeof code === 'string' && SAFE_CODE.test(code) ? code : error.name;
}

export async function logError(
	folder: string,
	time: number,
	hook: string,
	error: unknown,
): Promise<void> {
	const entry: string = `${new Date(time).toISOString()} ${hook} ${describeError(error)}\n`;
	try {
		const root: string | null = await resolveRoot(folder);
		if (root === null) {
			return;
		}
		const path: string | null = await resolveContained(root, join(root, LOG_FILE));
		if (path === null || !(await isPlainTarget(path))) {
			return;
		}
		const size: number = await stat(path).then(
			(stats: { size: number }): number => stats.size,
			(): number => 0,
		);
		const write: typeof appendFile =
			size + Buffer.byteLength(entry) > LOG_LIMIT_BYTES ? writeFile : appendFile;
		await write(path, entry, 'utf8');
	} catch {
		return;
	}
}

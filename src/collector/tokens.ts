import { createReadStream } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { extname, isAbsolute, resolve } from 'node:path';
import { clearTimeout, setTimeout } from 'node:timers';
import type { Tokens } from '../contract/event';
import { CollectorError } from './log';
import { isInside } from './paths';

export type OpenTranscript = (path: string, signal: AbortSignal) => AsyncIterable<string>;

export interface TokenRequest {
	path: string | null;
	root: string;
	includeSidechain: boolean;
	timeoutMs: number;
	open?: OpenTranscript | undefined;
}

const openFile: OpenTranscript = (path: string, signal: AbortSignal): AsyncIterable<string> =>
	createReadStream(path, { encoding: 'utf8', signal });

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertTranscript(root: string, target: string): void {
	if (extname(target) !== '.jsonl' || !isInside(root, target)) {
		throw new CollectorError('transcript-refused');
	}
}

async function resolveTranscript(path: string | null, root: string): Promise<string> {
	if (path === null || !isAbsolute(path)) {
		throw new CollectorError('transcript-refused');
	}
	const target: string = resolve(path);
	assertTranscript(resolve(root), target);
	const real: string = await realpath(target);
	assertTranscript(await realpath(root), real);
	return real;
}

function toCount(value: unknown): number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function collectUsage(
	line: string,
	includeSidechain: boolean,
	messages: Map<string, Tokens>,
): void {
	if (!line.includes('"usage"')) {
		return;
	}
	let entry: unknown;
	try {
		entry = JSON.parse(line);
	} catch {
		return;
	}
	if (!isRecord(entry) || (!includeSidechain && entry['isSidechain'] === true)) {
		return;
	}
	const message: unknown = entry['message'];
	if (!isRecord(message)) {
		return;
	}
	const { id, usage } = message;
	if (typeof id !== 'string' || !isRecord(usage)) {
		return;
	}
	messages.set(id, {
		input: toCount(usage['input_tokens']),
		output: toCount(usage['output_tokens']),
		cacheRead: toCount(usage['cache_read_input_tokens']),
		cacheWrite: toCount(usage['cache_creation_input_tokens']),
	});
}

async function sumTranscript(
	request: TokenRequest,
	open: OpenTranscript,
	signal: AbortSignal,
): Promise<Tokens> {
	const path: string = await resolveTranscript(request.path, request.root);
	const messages: Map<string, Tokens> = new Map<string, Tokens>();
	let partial: string[] = [];
	for await (const chunk of open(path, signal)) {
		const pieces: string[] = chunk.split('\n');
		const tail: string = pieces.pop() ?? '';
		if (pieces.length === 0) {
			partial.push(tail);
			continue;
		}
		pieces[0] = partial.join('') + (pieces[0] ?? '');
		for (const line of pieces) {
			collectUsage(line, request.includeSidechain, messages);
		}
		partial = [tail];
	}
	collectUsage(partial.join(''), request.includeSidechain, messages);

	const total: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	for (const message of messages.values()) {
		total.input += message.input;
		total.output += message.output;
		total.cacheRead += message.cacheRead;
		total.cacheWrite += message.cacheWrite;
	}
	return total;
}

export async function readTokens(request: TokenRequest): Promise<Tokens> {
	const controller: AbortController = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline: Promise<never> = new Promise<never>(
		(_: unknown, reject: (reason: CollectorError) => void): void => {
			timer = setTimeout((): void => {
				controller.abort();
				reject(new CollectorError('transcript-timeout'));
			}, request.timeoutMs);
		},
	);
	try {
		return await Promise.race([
			sumTranscript(request, request.open ?? openFile, controller.signal),
			deadline,
		]);
	} finally {
		clearTimeout(timer);
	}
}

import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { LINE_LIMIT_BYTES } from '../contract/constants';
import type { AgentVisionEvent, Tokens } from '../contract/event';
import { CollectorError, logError } from './log';
import { isHookName, normalize, type Draft } from './normalize';
import { isPlainTarget, resolveContained, resolveRoot } from './paths';
import { readTokens, type OpenTranscript } from './tokens';
import { createUlid } from './ulid';

export interface CollectorOptions {
	hook: string | undefined;
	readInput: () => Promise<string>;
	folder: string;
	home: string;
	now?: () => number;
	timeoutMs?: number;
	openTranscript?: OpenTranscript;
}

const TOKEN_TIMEOUT_MS: number = 3000;

async function complete(
	draft: Draft,
	options: CollectorOptions,
	report: (error: unknown) => Promise<void>,
): Promise<AgentVisionEvent> {
	if (draft.kind === 'plain') {
		return draft.event;
	}
	try {
		const tokens: Tokens = await readTokens({
			path: draft.transcript,
			root: join(options.home, '.claude', 'projects'),
			includeSidechain: draft.includeSidechain,
			timeoutMs: options.timeoutMs ?? TOKEN_TIMEOUT_MS,
			open: options.openTranscript,
		});
		return { ...draft.event, tokens };
	} catch (error) {
		await report(error);
		return { ...draft.event, tokens: null, tokensPending: true };
	}
}

function allowed(target: string | null): string {
	if (target === null) {
		throw new CollectorError('link-refused');
	}
	return target;
}

async function append(folder: string, event: AgentVisionEvent): Promise<void> {
	const line: string = `${JSON.stringify(event)}\n`;
	if (Buffer.byteLength(line) >= LINE_LIMIT_BYTES) {
		throw new CollectorError('line-too-long');
	}
	const root: string = allowed(await resolveRoot(folder));
	const events: string = allowed(await resolveContained(root, join(root, 'events')));
	await mkdir(events, { recursive: true });
	const file: string = allowed(
		await resolveContained(root, join(events, `${event.session}.jsonl`)),
	);
	if (!(await isPlainTarget(file))) {
		throw new CollectorError('target-refused');
	}
	await appendFile(file, line, 'utf8');
}

export async function runCollector(options: CollectorOptions): Promise<void> {
	const now: () => number = options.now ?? Date.now;
	const time: number = now();
	const hook: string | undefined = options.hook;
	const known: boolean = isHookName(hook);
	const report: (error: unknown) => Promise<void> = (error: unknown): Promise<void> =>
		logError(options.folder, time, known ? String(hook) : '-', error);
	try {
		if (!isHookName(hook)) {
			throw new CollectorError('unknown-hook');
		}
		const payload: unknown = JSON.parse(await options.readInput());
		const draft: Draft | null = normalize(hook, payload, {
			id: createUlid(time),
			time: new Date(time).toISOString(),
		});
		if (draft !== null) {
			await append(options.folder, await complete(draft, options, report));
		}
	} catch (error) {
		await report(error);
	}
}

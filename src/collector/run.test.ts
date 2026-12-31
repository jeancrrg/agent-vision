import { readdirSync, readFileSync } from 'node:fs';
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COLLECTOR_VERSION, eventSchema } from '../contract';
import { runCollector, type CollectorOptions } from './run';
import {
	assistantLine,
	createWorkspace,
	readLines,
	usage,
	writeTranscript,
	type Workspace,
} from './testing';

type Payload = Record<string, unknown>;

interface Recorded {
	hook: string;
	payload: Payload;
}

const NOW: number = Date.parse('2026-12-10T14:03:22.118Z');
const FIXTURES: string = join(import.meta.dirname, '../../fixtures/hooks/win32');
const SESSION: string = '4ba0c1';
const LONE_SURROGATES: string = '\udc00'.repeat(128);
const UNSAFE: [string, string][] = [
	['is too long', `SEGREDO${'a'.repeat(122)}`],
	['contains a line break', 'SEGREDO\nx'],
	['contains a carriage return', 'SEGREDO\rx'],
	['contains a line separator', 'SEGREDO\u2028x'],
	['contains a control character', 'SEGREDO\u0000x'],
	['contains a C1 control character', 'SEGREDO\u0085x'],
];

const COMMON: string[] = ['v', 'id', 'time', 'source', 'collector', 'session', 'event'];
const ALLOWED: Record<string, string[]> = {
	session_start: ['reason', 'model', 'agentType'],
	request: ['auto', 'promptId'],
	agent_call: ['toolUseId', 'agentType', 'callerId', 'description', 'model', 'promptId'],
	agent_link: ['toolUseId', 'agentId', 'agentType', 'model', 'promptId'],
	agent_start: ['agentId', 'agentType', 'promptId'],
	agent_stop: ['agentId', 'agentType', 'tokens', 'tokensPending', 'promptId'],
	turn_stop: ['tokens', 'tokensPending', 'runningAgents', 'promptId'],
	session_end: ['reason', 'promptId'],
};

const EVENT_BY_HOOK: Record<string, string> = {
	SessionStart: 'session_start',
	UserPromptSubmit: 'request',
	PreToolUse: 'agent_call',
	PostToolUse: 'agent_link',
	SubagentStart: 'agent_start',
	SubagentStop: 'agent_stop',
	Stop: 'turn_stop',
	SessionEnd: 'session_end',
};

const sessions: [string, Recorded[]][] = readdirSync(FIXTURES).map(
	(name: string): [string, Recorded[]] => [
		name,
		readFileSync(join(FIXTURES, name), 'utf8')
			.split('\n')
			.filter((line: string): boolean => line !== '')
			.map((line: string): Recorded => JSON.parse(line) as Recorded),
	],
);

const recorded: Recorded[] = sessions.flatMap(
	([, items]: [string, Recorded[]]): Recorded[] => items,
);

function producesEvent({ hook, payload }: Recorded): boolean {
	return !hook.endsWith('ToolUse') || payload['tool_name'] === 'Agent';
}

let workspace: Workspace;

beforeEach(async (): Promise<void> => {
	workspace = await createWorkspace();
});

afterEach(async (): Promise<void> => {
	await rm(workspace.root, { recursive: true, force: true });
});

async function run(
	hook: string | undefined,
	payload: unknown,
	options: Partial<CollectorOptions> = {},
): Promise<void> {
	await runCollector({
		hook,
		readInput: (): Promise<string> =>
			Promise.resolve(typeof payload === 'string' ? payload : JSON.stringify(payload)),
		folder: workspace.folder,
		home: workspace.home,
		now: (): number => NOW,
		...options,
	});
}

async function record(items: Recorded[]): Promise<void> {
	const { folder, home }: Workspace = workspace;
	for (const { hook, payload } of items) {
		await run(hook, payload, { folder, home });
	}
}

function eventsFile(session: string): string {
	return join(workspace.folder, 'events', `${session}.jsonl`);
}

async function lastEvent(session: string = SESSION): Promise<Record<string, unknown>> {
	const lines: Record<string, unknown>[] = await readLines(eventsFile(session));
	return lines.at(-1) ?? {};
}

async function errorLog(): Promise<string> {
	return readFile(join(workspace.folder, 'collector-errors.log'), 'utf8').catch((): string => '');
}

async function written(): Promise<string[]> {
	return readdir(workspace.folder, { recursive: true });
}

function secretsOf(value: unknown): string[] {
	if (Array.isArray(value)) {
		return value.flatMap(secretsOf);
	}
	if (value === null || typeof value !== 'object') {
		return [];
	}
	return Object.entries(value).flatMap(([key, inner]: [string, unknown]): string[] => {
		const secret: boolean = [
			'prompt',
			'last_assistant_message',
			'command',
			'file_path',
			'content',
			'stdout',
			'outputFile',
			'transcript_path',
			'agent_transcript_path',
			'cwd',
		].includes(key);
		return secret && typeof inner === 'string' && inner.length > 8 ? [inner] : secretsOf(inner);
	});
}

describe('runCollector events from real payloads', () => {
	it('should cover every event produced by the recorded payloads', (): void => {
		const names: Set<string | undefined> = new Set<string | undefined>(
			recorded.filter(producesEvent).map(({ hook }: Recorded) => EVENT_BY_HOOK[hook]),
		);

		expect([...names].sort()).toEqual(Object.keys(ALLOWED).sort());
	});

	it.each(sessions)(
		'should write one contract-valid line with only allowed fields for each hook of %s',
		async (_name: string, items: Recorded[]): Promise<void> => {
			await record(items);

			const files: string[] = await readdir(join(workspace.folder, 'events'));
			const names: unknown[] = [];
			for (const file of files) {
				for (const line of await readLines(join(workspace.folder, 'events', file))) {
					names.push(line['event']);
					expect(eventSchema.parse(line)).toEqual(line);
					const allowed: string[] = [
						...COMMON,
						...(ALLOWED[String(line['event'])] ?? []),
					];
					expect(allowed).toEqual(expect.arrayContaining(Object.keys(line)));
				}
			}

			expect(names.sort()).toEqual(
				items
					.filter(producesEvent)
					.map(({ hook }: Recorded) => EVENT_BY_HOOK[hook])
					.sort(),
			);
		},
	);

	it.each(sessions)(
		'should not write prompts, responses, tool input or paths from %s',
		async (_name: string, items: Recorded[]): Promise<void> => {
			await record(items);

			const files: string[] = await readdir(join(workspace.folder, 'events'));
			const text: string = (
				await Promise.all(
					files.map((file: string): Promise<string> =>
						readFile(join(workspace.folder, 'events', file), 'utf8'),
					),
				)
			).join('');
			const log: string = await errorLog();

			for (const secret of recorded.flatMap((item: Recorded): string[] => secretsOf(item))) {
				expect(text).not.toContain(JSON.stringify(secret).slice(1, -1));
				expect(log).not.toContain(secret);
			}
		},
	);

	it.each([
		['SessionStart', { source: 'startup' }, { event: 'session_start', reason: 'startup' }],
		['SessionEnd', { reason: 'clear' }, { event: 'session_end', reason: 'clear' }],
		[
			'SubagentStart',
			{ agent_id: 'a1', agent_type: 'alpha', prompt_id: 'p1' },
			{ event: 'agent_start', agentId: 'a1', agentType: 'alpha', promptId: 'p1' },
		],
		[
			'PreToolUse',
			{
				tool_name: 'Agent',
				tool_use_id: 't1',
				agent_type: 'orchestrator-agent',
				tool_input: { subagent_type: 'alpha', description: 'Ler', model: 'sonnet' },
			},
			{
				event: 'agent_call',
				toolUseId: 't1',
				agentType: 'alpha',
				callerId: null,
				description: 'Ler',
				model: 'sonnet',
			},
		],
		[
			'PreToolUse',
			{
				tool_name: 'Agent',
				tool_use_id: 't2',
				agent_id: 'a1',
				tool_input: { subagent_type: 'gamma' },
			},
			{
				event: 'agent_call',
				toolUseId: 't2',
				agentType: 'gamma',
				callerId: 'a1',
				description: '',
			},
		],
		[
			'PostToolUse',
			{
				tool_name: 'Agent',
				tool_use_id: 't1',
				tool_input: { subagent_type: 'alpha' },
				tool_response: { agentId: 'a1', resolvedModel: 'claude-haiku-5-5' },
			},
			{
				event: 'agent_link',
				toolUseId: 't1',
				agentId: 'a1',
				agentType: 'alpha',
				model: 'claude-haiku-5-5',
			},
		],
	])(
		'should normalize %s',
		async (hook: string, payload: Payload, expected: Payload): Promise<void> => {
			await run(hook, { session_id: SESSION, ...payload });

			expect(await lastEvent()).toEqual({
				v: 1,
				id: expect.any(String) as string,
				time: '2026-12-10T14:03:22.118Z',
				source: 'claude-code',
				collector: COLLECTOR_VERSION,
				session: SESSION,
				...expected,
			});
		},
	);

	it.each([
		['<task-notification>\n<task-id>a1</task-id>', true],
		['Leia o arquivo <task-notification>', false],
	])('should flag request %j with auto %s', async (prompt: string, auto: boolean) => {
		await run('UserPromptSubmit', { session_id: SESSION, prompt });

		const event: Record<string, unknown> = await lastEvent();
		expect(event['auto']).toBe(auto);
		expect(JSON.stringify(event)).not.toContain('task-');
	});

	it('should generate different ids when events happen at the same instant', async (): Promise<void> => {
		await run('SessionEnd', { session_id: SESSION, reason: 'clear' });
		await run('SessionEnd', { session_id: SESSION, reason: 'clear' });

		const lines: Record<string, unknown>[] = await readLines(eventsFile(SESSION));
		expect(new Set(lines.map((line: Record<string, unknown>) => line['id'])).size).toBe(2);
	});

	it('should omit the agent type on agent_stop when it is empty', async (): Promise<void> => {
		await run('SubagentStop', { session_id: SESSION, agent_id: 'a1', agent_type: '' });

		const event: Record<string, unknown> = await lastEvent();
		expect(event).not.toHaveProperty('agentType');
		expect(event).not.toHaveProperty('callerId');
		expect(event).not.toHaveProperty('description');
		expect(eventSchema.parse(event)).toEqual(event);
	});

	it.each([
		['a'.repeat(500), 'a'.repeat(200)],
		[`${'a'.repeat(199)}\u{1F600}`, 'a'.repeat(199)],
	])(
		'should truncate the description to 200 characters',
		async (input: string, expected: string) => {
			await run('PreToolUse', {
				session_id: SESSION,
				tool_name: 'Agent',
				tool_use_id: 't1',
				tool_input: { subagent_type: 'alpha', description: input },
			});

			expect((await lastEvent())['description']).toBe(expected);
		},
	);

	it('should write an empty description and nothing from the prompt when description is missing', async (): Promise<void> => {
		await run('PreToolUse', {
			session_id: SESSION,
			tool_name: 'Agent',
			tool_use_id: 't1',
			tool_input: { subagent_type: 'alpha', prompt: 'SEGREDO-do-prompt' },
		});

		const event: Record<string, unknown> = await lastEvent();
		expect(event['description']).toBe('');
		expect(JSON.stringify(event)).not.toContain('SEGREDO');
		expect(await errorLog()).toBe('');
	});

	it('should silently ignore a tool other than Agent', async (): Promise<void> => {
		await run('PreToolUse', { session_id: SESSION, tool_name: 'Read', tool_use_id: 't1' });

		expect(await written()).toEqual([]);
	});
});

describe('runCollector failures', () => {
	it.each([
		['input that is not JSON', 'SessionEnd', 'SEGREDO {{{', 'SyntaxError'],
		['input that is not an object', 'SessionEnd', '[1]', 'invalid-payload'],
		['an unknown hook', 'SEGREDO', '{}', 'unknown-hook'],
		['a missing hook', undefined, '{}', 'unknown-hook'],
		['a missing session', 'SessionEnd', '{"reason":"SEGREDO"}', 'invalid-session'],
		[
			'a missing required field',
			'SubagentStart',
			'{"session_id":"s1","agent_type":"SEGREDO"}',
			'missing-field:agent_id',
		],
		[
			'a line of 4 KB or more',
			'PreToolUse',
			JSON.stringify({
				session_id: 's1',
				prompt_id: LONE_SURROGATES,
				tool_name: 'Agent',
				tool_use_id: LONE_SURROGATES,
				agent_id: LONE_SURROGATES,
				tool_input: {
					subagent_type: LONE_SURROGATES,
					model: LONE_SURROGATES,
					description: '\udc00'.repeat(200),
				},
			}),
			'line-too-long',
		],
	])(
		'should log %s without payload content and write no event',
		async (_name: string, hook: string | undefined, input: string, code: string) => {
			await run(hook, input);

			const log: string = await errorLog();
			expect(log).toContain(code);
			expect(log).not.toContain('SEGREDO');
			expect(await written()).toEqual(['collector-errors.log']);
		},
	);

	it.each([
		'../fora',
		'..\\fora',
		'a/b',
		'C:\\temp\\x',
		'..',
		'.',
		'',
		'NUL',
		'com1',
		'x'.repeat(200),
	])('should refuse session %j as a file name', async (session: string) => {
		await run('SessionEnd', { session_id: session, reason: 'clear' });

		expect(await written()).toEqual(['collector-errors.log']);
		expect(await errorLog()).toContain('invalid-session');
	});

	it('should not throw when not even the log can be written', async (): Promise<void> => {
		const blocked: string = join(workspace.root, 'arquivo');
		await writeFile(blocked, 'x', 'utf8');

		await expect(
			run('SessionEnd', { session_id: SESSION, reason: 'clear' }, { folder: blocked }),
		).resolves.toBeUndefined();
	});

	it('should log a failure to read the input', async (): Promise<void> => {
		await run('SessionEnd', '', {
			readInput: (): Promise<string> => Promise.reject(new Error('SEGREDO')),
		});

		expect(await errorLog()).toContain('Error');
		expect(await errorLog()).not.toContain('SEGREDO');
	});

	it('should discard the old log when it would exceed 1 MB', async (): Promise<void> => {
		const path: string = join(workspace.folder, 'collector-errors.log');
		await writeFile(path, 'x'.repeat(1024 * 1024 - 10), 'utf8');

		await run('SessionEnd', 'não é JSON');

		expect((await stat(path)).size).toBeLessThan(1024);
		expect(await errorLog()).toContain('SyntaxError');
	});
});

describe('runCollector short texts from the payload', () => {
	const call: Payload = {
		tool_name: 'Agent',
		tool_use_id: 't1',
		tool_input: { subagent_type: 'alpha' },
	};

	it.each<[string, string, string, (value: string) => Payload]>([
		['SessionStart', 'reason', 'source', (value: string): Payload => ({ source: value })],
		['SessionEnd', 'reason', 'reason', (value: string): Payload => ({ reason: value })],
		[
			'SubagentStart',
			'agentId',
			'agent_id',
			(value: string): Payload => ({ agent_id: value, agent_type: 'alpha' }),
		],
		[
			'SubagentStart',
			'agentType',
			'agent_type',
			(value: string): Payload => ({ agent_id: 'a1', agent_type: value }),
		],
		[
			'PreToolUse',
			'toolUseId',
			'tool_use_id',
			(value: string): Payload => ({ ...call, tool_use_id: value }),
		],
		[
			'PreToolUse',
			'callerId',
			'agent_id',
			(value: string): Payload => ({ ...call, agent_id: value }),
		],
		[
			'PreToolUse',
			'agentType',
			'subagent_type',
			(value: string): Payload => ({ ...call, tool_input: { subagent_type: value } }),
		],
		[
			'PostToolUse',
			'agentId',
			'agentId',
			(value: string): Payload => ({ ...call, tool_response: { agentId: value } }),
		],
	])(
		'should discard the %s event when %s is invalid',
		async (
			hook: string,
			_name: string,
			field: string,
			build: (value: string) => Payload,
		): Promise<void> => {
			for (const [, value] of UNSAFE) {
				await run(hook, { session_id: SESSION, ...build(value) });
			}

			const log: string = await errorLog();
			expect(await written()).toEqual(['collector-errors.log']);
			expect(log.split(`${hook} invalid-field:${field}\n`)).toHaveLength(UNSAFE.length + 1);
			expect(log).not.toContain('SEGREDO');
		},
	);

	it.each(UNSAFE)(
		'should omit optional fields when the value %s',
		async (_name: string, value: string) => {
			await run('SessionStart', {
				session_id: SESSION,
				source: 'startup',
				model: value,
				prompt_id: value,
			});
			await run('PreToolUse', {
				session_id: SESSION,
				...call,
				tool_input: { subagent_type: 'alpha', model: value },
			});
			await run('PostToolUse', {
				session_id: SESSION,
				...call,
				tool_response: { agentId: 'a1', resolvedModel: value },
			});
			await run('SubagentStop', { session_id: SESSION, agent_id: 'a1', agent_type: value });

			const lines: Record<string, unknown>[] = await readLines(eventsFile(SESSION));
			expect(lines).toHaveLength(4);
			for (const line of lines) {
				expect(line).not.toHaveProperty('model');
				expect(line).not.toHaveProperty('promptId');
				expect(eventSchema.parse(line)).toEqual(line);
			}
			expect(lines[3]).not.toHaveProperty('agentType');
			expect(JSON.stringify(lines)).not.toContain('SEGREDO');
		},
	);

	it('should accept a text with 128 characters', async (): Promise<void> => {
		await run('SessionEnd', { session_id: SESSION, reason: 'a'.repeat(128) });

		expect((await lastEvent())['reason']).toBe('a'.repeat(128));
	});

	it('should not apply the length limit to the transcript path', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', `${'p'.repeat(120)}.jsonl`);
		await writeTranscript(path, [assistantLine('m1', usage(1, 2, 3, 4), false)]);

		await run('Stop', { session_id: SESSION, transcript_path: path });

		expect((await lastEvent())['tokens']).toEqual({
			input: 1,
			output: 2,
			cacheRead: 3,
			cacheWrite: 4,
		});
	});
});

describe('runCollector event tokens', () => {
	it('should sum the agent transcript on agent_stop', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', 'agent-a1.jsonl');
		await writeTranscript(path, [
			assistantLine('m1', usage(10, 20, 30, 40), true),
			assistantLine('m1', usage(10, 20, 30, 40), true),
			assistantLine('m2', usage(1, 2, 3, 4), true),
		]);

		await run('SubagentStop', {
			session_id: SESSION,
			agent_id: 'a1',
			agent_type: 'alpha',
			agent_transcript_path: path,
			transcript_path: join(workspace.projects, 'work', 'principal.jsonl'),
		});

		const event: Record<string, unknown> = await lastEvent();
		expect(event['tokens']).toEqual({ input: 11, output: 22, cacheRead: 33, cacheWrite: 44 });
		expect(event).not.toHaveProperty('tokensPending');
		expect(eventSchema.parse(event)).toEqual(event);
		expect(JSON.stringify(event)).not.toContain('SEGREDO');
	});

	it('should sum only the orchestrator on turn_stop', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', 'principal.jsonl');
		await writeTranscript(path, [
			assistantLine('m1', usage(5, 6, 7, 8), false),
			assistantLine('m2', usage(100, 100, 100, 100), true),
		]);

		await run('Stop', { session_id: SESSION, transcript_path: path });

		const event: Record<string, unknown> = await lastEvent();
		expect(event['tokens']).toEqual({ input: 5, output: 6, cacheRead: 7, cacheWrite: 8 });
		expect(eventSchema.parse(event)).toEqual(event);
	});

	it.each([
		['missing', (): unknown => join(workspace.projects, 'work', 'nada.jsonl'), 'ENOENT'],
		['not provided', (): unknown => undefined, 'transcript-refused'],
		['outside projects', (): unknown => join(workspace.home, 'x.jsonl'), 'transcript-refused'],
	])(
		'should write pending tokens when the transcript is %s',
		async (_name: string, path: () => unknown, code: string): Promise<void> => {
			await writeTranscript(join(workspace.home, 'x.jsonl'), [
				assistantLine('m1', usage(1, 1, 1, 1), false),
			]);

			await run('Stop', { session_id: SESSION, transcript_path: path() });

			const event: Record<string, unknown> = await lastEvent();
			expect(event).toMatchObject({ tokens: null, tokensPending: true });
			expect(eventSchema.parse(event)).toEqual(event);
			expect(await errorLog()).toContain(code);
			expect(await errorLog()).not.toContain(workspace.home);
		},
	);

	it('should write pending tokens when reading exceeds the time limit', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', 'lento.jsonl');
		await writeTranscript(path, []);

		await run(
			'Stop',
			{ session_id: SESSION, transcript_path: path },
			{
				timeoutMs: 20,
				openTranscript: (): AsyncIterable<string> => ({
					[Symbol.asyncIterator]: (): AsyncIterator<string> => ({
						next: (): Promise<IteratorResult<string>> =>
							new Promise<IteratorResult<string>>((): void => undefined),
					}),
				}),
			},
		);

		expect(await lastEvent()).toMatchObject({ tokens: null, tokensPending: true });
		expect(await errorLog()).toContain('transcript-timeout');
	});
});

describe('runCollector privacy', () => {
	const marked: Record<string, string> = Object.fromEntries(
		[
			'request',
			'response',
			'code',
			'instructions',
			'question',
			'command',
			'plan',
			'refusal',
			'apiError',
			'orchestrator',
		].map((name: string): [string, string] => [name, `MARKER-${name}`]),
	);
	const payload: Payload = {
		session_id: SESSION,
		agent_id: 'a1',
		prompt: marked['request'],
		last_assistant_message: marked['response'],
		custom_instructions: marked['instructions'],
		denial_reason: marked['refusal'],
		error_details: marked['apiError'],
		error_message: marked['apiError'],
		message: marked['apiError'],
		background_tasks: [
			{
				type: 'subagent',
				status: 'running',
				description: marked['instructions'],
				command: marked['command'],
			},
		],
		tool_response: { agentId: 'a1', content: marked['code'], stdout: marked['response'] },
		tool_input: {
			subagent_type: 'alpha',
			prompt: marked['instructions'],
			content: marked['code'],
			new_string: marked['code'],
			command: marked['command'],
			plan: marked['plan'],
			questions: [{ question: marked['question'] }],
		},
	};

	it.each<[string, Payload]>([
		['SessionStart', { source: 'startup', agent_type: marked['orchestrator'] }],
		['UserPromptSubmit', {}],
		['PreToolUse', { tool_name: 'Agent', tool_use_id: 't1' }],
		['PreToolUse', { tool_name: 'AskUserQuestion' }],
		['PermissionRequest', { tool_name: 'Bash' }],
		['PermissionRequest', { tool_name: 'ExitPlanMode' }],
		['PostToolUse', { tool_name: 'Agent', tool_use_id: 't1' }],
		['PostToolBatch', {}],
		['SubagentStart', { agent_type: 'alpha' }],
		['SubagentStop', { agent_type: 'alpha' }],
		['Stop', {}],
		['Interrupt', { source: marked['refusal'], reason: marked['refusal'] }],
		['StopFailure', { error: marked['apiError'] }],
		['SessionEnd', { reason: 'clear' }],
	])(
		'should keep only the orchestrator name out of the content of %s %j',
		async (hook: string, extra: Payload): Promise<void> => {
			await run(hook, { ...payload, ...extra });

			const text: string = await readFile(eventsFile(SESSION), 'utf8');
			const expected: string[] = hook === 'SessionStart' ? ['MARKER-orchestrator'] : [];
			expect(text.match(/MARKER-[A-Za-z]+/g) ?? []).toEqual(expected);
			expect(await errorLog()).not.toContain('MARKER-');
		},
	);
});

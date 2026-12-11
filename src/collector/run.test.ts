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
	['longo demais', `SEGREDO${'a'.repeat(122)}`],
	['com quebra de linha', 'SEGREDO\nx'],
	['com retorno de carro', 'SEGREDO\rx'],
	['com separador de linha', 'SEGREDO\u2028x'],
	['com caractere de controle', 'SEGREDO\u0000x'],
	['com controle C1', 'SEGREDO\u0085x'],
];

const COMMON: string[] = ['v', 'id', 'time', 'source', 'collector', 'session', 'event'];
const ALLOWED: Record<string, string[]> = {
	session_start: ['reason', 'model'],
	request: ['auto', 'promptId'],
	agent_call: ['toolUseId', 'agentType', 'callerId', 'description', 'model', 'promptId'],
	agent_link: ['toolUseId', 'agentId', 'agentType', 'model', 'promptId'],
	agent_start: ['agentId', 'agentType', 'promptId'],
	agent_stop: ['agentId', 'agentType', 'tokens', 'tokensPending', 'promptId'],
	turn_stop: ['tokens', 'tokensPending', 'promptId'],
	session_end: ['reason', 'promptId'],
};

const recorded: Recorded[] = readdirSync(FIXTURES).flatMap((name: string): Recorded[] =>
	readFileSync(join(FIXTURES, name), 'utf8')
		.split('\n')
		.filter((line: string): boolean => line !== '')
		.map((line: string): Recorded => JSON.parse(line) as Recorded),
);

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

describe('US-12: eventos a partir dos payloads reais', () => {
	it('grava uma linha válida no contrato para cada hook, sem campo fora da RN-07', async (): Promise<void> => {
		let expected: number = 0;
		for (const { hook, payload } of recorded) {
			await run(hook, payload);
			if (!hook.endsWith('ToolUse') || payload['tool_name'] === 'Agent') {
				expected += 1;
			}
		}

		const files: string[] = await readdir(join(workspace.folder, 'events'));
		let total: number = 0;
		const names: Set<unknown> = new Set<unknown>();
		for (const file of files) {
			for (const line of await readLines(join(workspace.folder, 'events', file))) {
				total += 1;
				names.add(line['event']);
				expect(eventSchema.parse(line)).toEqual(line);
				const allowed: string[] = [...COMMON, ...(ALLOWED[String(line['event'])] ?? [])];
				expect(allowed).toEqual(expect.arrayContaining(Object.keys(line)));
			}
		}

		expect(total).toBe(expected);
		expect([...names].sort()).toEqual(Object.keys(ALLOWED).sort());
	});

	it('não grava prompt, resposta, entrada de ferramenta nem caminho', async (): Promise<void> => {
		for (const { hook, payload } of recorded) {
			await run(hook, payload);
		}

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
	});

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
	])('normaliza %s', async (hook: string, payload: Payload, expected: Payload): Promise<void> => {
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
	});

	it.each([
		['<task-notification>\n<task-id>a1</task-id>', true],
		['Leia o arquivo <task-notification>', false],
	])('marca o pedido %j com auto %s (RN-03)', async (prompt: string, auto: boolean) => {
		await run('UserPromptSubmit', { session_id: SESSION, prompt });

		const event: Record<string, unknown> = await lastEvent();
		expect(event['auto']).toBe(auto);
		expect(JSON.stringify(event)).not.toContain('task-');
	});

	it('gera ids diferentes para eventos no mesmo instante', async (): Promise<void> => {
		await run('SessionEnd', { session_id: SESSION, reason: 'clear' });
		await run('SessionEnd', { session_id: SESSION, reason: 'clear' });

		const lines: Record<string, unknown>[] = await readLines(eventsFile(SESSION));
		expect(new Set(lines.map((line: Record<string, unknown>) => line['id'])).size).toBe(2);
	});

	it('omite o tipo de agente vazio no agent_stop (RN-04)', async (): Promise<void> => {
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
	])('corta a descrição em 200 caracteres (RN-07)', async (input: string, expected: string) => {
		await run('PreToolUse', {
			session_id: SESSION,
			tool_name: 'Agent',
			tool_use_id: 't1',
			tool_input: { subagent_type: 'alpha', description: input },
		});

		expect((await lastEvent())['description']).toBe(expected);
	});

	it('grava descrição vazia e nada do prompt quando falta description (RN-07)', async (): Promise<void> => {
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

	it('ignora em silêncio ferramenta que não é Agent', async (): Promise<void> => {
		await run('PreToolUse', { session_id: SESSION, tool_name: 'Read', tool_use_id: 't1' });

		expect(await written()).toEqual([]);
	});
});

describe('US-12: falhas do coletor', () => {
	it.each([
		['entrada que não é JSON', 'SessionEnd', 'SEGREDO {{{', 'SyntaxError'],
		['entrada que não é objeto', 'SessionEnd', '[1]', 'invalid-payload'],
		['hook desconhecido', 'SEGREDO', '{}', 'unknown-hook'],
		['hook ausente', undefined, '{}', 'unknown-hook'],
		['sessão ausente', 'SessionEnd', '{"reason":"SEGREDO"}', 'invalid-session'],
		[
			'campo obrigatório ausente',
			'SubagentStart',
			'{"session_id":"s1","agent_type":"SEGREDO"}',
			'missing-field:agent_id',
		],
		[
			'linha de 4 KB ou mais',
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
		'registra %s sem conteúdo do payload e não grava evento',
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
	])('recusa a sessão %j como nome de arquivo', async (session: string) => {
		await run('SessionEnd', { session_id: session, reason: 'clear' });

		expect(await written()).toEqual(['collector-errors.log']);
		expect(await errorLog()).toContain('invalid-session');
	});

	it('não lança quando nem o log pode ser gravado', async (): Promise<void> => {
		const blocked: string = join(workspace.root, 'arquivo');
		await writeFile(blocked, 'x', 'utf8');

		await expect(
			run('SessionEnd', { session_id: SESSION, reason: 'clear' }, { folder: blocked }),
		).resolves.toBeUndefined();
	});

	it('registra falha de leitura da entrada', async (): Promise<void> => {
		await run('SessionEnd', '', {
			readInput: (): Promise<string> => Promise.reject(new Error('SEGREDO')),
		});

		expect(await errorLog()).toContain('Error');
		expect(await errorLog()).not.toContain('SEGREDO');
	});

	it('limita o log a 1 MB (RNF11)', async (): Promise<void> => {
		const path: string = join(workspace.folder, 'collector-errors.log');
		await writeFile(path, 'x'.repeat(1024 * 1024 - 10), 'utf8');

		await run('SessionEnd', 'não é JSON');

		expect((await stat(path)).size).toBeLessThan(1024);
		expect(await errorLog()).toContain('SyntaxError');
	});
});

describe('US-12: textos curtos vindos do payload (RN-07)', () => {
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
		'descarta %s com %s inválido',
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

	it.each(UNSAFE)('omite campo opcional %s', async (_name: string, value: string) => {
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
	});

	it('aceita texto de 128 caracteres', async (): Promise<void> => {
		await run('SessionEnd', { session_id: SESSION, reason: 'a'.repeat(128) });

		expect((await lastEvent())['reason']).toBe('a'.repeat(128));
	});

	it('não aplica o limite ao caminho do transcript', async (): Promise<void> => {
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

describe('US-13: tokens no evento', () => {
	it('soma o transcript do agente no agent_stop', async (): Promise<void> => {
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

	it('soma só o orquestrador no turn_stop (RN-08)', async (): Promise<void> => {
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
		['ausente', (): unknown => join(workspace.projects, 'work', 'nada.jsonl'), 'ENOENT'],
		['não informado', (): unknown => undefined, 'transcript-refused'],
		['fora de projects', (): unknown => join(workspace.home, 'x.jsonl'), 'transcript-refused'],
	])(
		'grava tokens pendentes com transcript %s',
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

	it('grava tokens pendentes quando a leitura passa do limite', async (): Promise<void> => {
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

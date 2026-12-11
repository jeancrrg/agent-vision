import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { join } from 'node:path';
import type { Tokens } from '../src/contract/event';
import { COLLECTOR_VERSION } from '../src/contract/version';
import {
	createSandbox,
	expectContractLine,
	hookEnvironment,
	listFiles,
	loadHooks,
	readEvents,
	readLog,
	readWrittenText,
	relocatePayload,
	removeSandbox,
	send,
	type HookRecord,
	type Line,
	type Sandbox,
} from './collector-harness';
import { expect, test } from './support';

interface SessionScript {
	name: string;
	events: string[];
}

const SESSIONS: SessionScript[] = [
	{
		name: 's1-simple',
		events: [
			'session_start',
			'request',
			'agent_call',
			'agent_start',
			'agent_link',
			'turn_stop',
			'agent_stop',
			'request',
			'turn_stop',
			'session_end',
		],
	},
	{
		name: 's2-parallel',
		events: [
			'session_start',
			'request',
			'agent_call',
			'agent_start',
			'agent_call',
			'agent_call',
			'agent_start',
			'agent_start',
			'agent_stop',
			'agent_link',
			'agent_stop',
			'agent_link',
			'agent_stop',
			'agent_link',
			'turn_stop',
			'session_end',
		],
	},
	{
		name: 's3-background',
		events: [
			'session_start',
			'request',
			'agent_call',
			'agent_start',
			'agent_link',
			'turn_stop',
			'agent_stop',
			'request',
			'turn_stop',
			'session_end',
		],
	},
	{
		name: 's4-nested',
		events: [
			'session_start',
			'request',
			'agent_call',
			'agent_start',
			'agent_link',
			'turn_stop',
			'agent_call',
			'agent_start',
			'agent_stop',
			'agent_link',
			'agent_stop',
			'request',
			'turn_stop',
			'session_end',
		],
	},
	{ name: 's5-interrupted', events: ['session_start', 'request', 'agent_call', 'agent_start'] },
];

const RECORDED_KEYS: ReadonlySet<string> = new Set<string>([
	'session_id',
	'prompt_id',
	'hook_event_name',
	'tool_name',
	'tool_use_id',
	'agent_id',
	'agent_type',
	'source',
	'reason',
	'model',
	'resolvedModel',
	'agentId',
	'subagent_type',
	'tool_input.description',
]);

const MAIN_TOTAL: Tokens = { input: 110, output: 365, cacheRead: 4700, cacheWrite: 60 };
const AGENT_TOTAL: Tokens = { input: 17, output: 165, cacheRead: 1900, cacheWrite: 1000 };

let sandbox: Sandbox;

test.beforeEach(async (): Promise<void> => {
	sandbox = await createSandbox();
});

test.afterEach(async (): Promise<void> => {
	await removeSandbox(sandbox);
});

function poison(value: unknown, key: string, parent: string): unknown {
	if (typeof value === 'string') {
		const kept: boolean =
			RECORDED_KEYS.has(`${parent}.${key}`) ||
			(key !== 'description' && RECORDED_KEYS.has(key));
		return kept ? value : `MARCA-${parent}-${key}`;
	}
	if (Array.isArray(value)) {
		return value.map((item: unknown): unknown => poison(item, key, parent));
	}
	if (typeof value === 'object' && value !== null) {
		return Object.fromEntries(
			Object.entries(value).map(([name, item]: [string, unknown]): [string, unknown] => [
				name,
				poison(item, name, key),
			]),
		);
	}
	return value;
}

for (const script of SESSIONS) {
	test(`US-12: sessão ${script.name} gera uma linha do contrato v1 por hook registrado`, async (): Promise<void> => {
		const records: HookRecord[] = await loadHooks(script.name);
		const session: string = String(records[0]?.payload['session_id']);

		for (const record of records) {
			send(sandbox, record.hook, await relocatePayload(sandbox, record.payload));
		}

		const lines: Line[] = await readEvents(sandbox, session);
		expect(lines.map((line: Line): unknown => line['event'])).toEqual(script.events);
		lines.forEach(expectContractLine);
		expect(new Set(lines.map((line: Line): unknown => line['id'])).size).toBe(lines.length);
		for (const line of lines) {
			expect(line).toMatchObject({
				v: 1,
				session,
				source: 'claude-code',
				collector: COLLECTOR_VERSION,
			});
			if (line['event'] === 'agent_stop') {
				expect(line['tokens']).toEqual(AGENT_TOTAL);
			}
			if (line['event'] === 'turn_stop') {
				expect(line['tokens']).toEqual(MAIN_TOTAL);
			}
		}
		expect(await readLog(sandbox)).toBe('');
		expect(await listFiles(sandbox.project)).toEqual([
			'.claude/agent-vision/collector.mjs',
			`.claude/agent-vision/events/${session}.jsonl`,
		]);
	});
}

test('US-12: a cadeia de chamadas aninhadas liga chamador, chamada e agente', async (): Promise<void> => {
	const records: HookRecord[] = await loadHooks('s4-nested');
	for (const record of records) {
		send(sandbox, record.hook, await relocatePayload(sandbox, record.payload));
	}

	const lines: Line[] = await readEvents(sandbox, String(records[0]?.payload['session_id']));
	const calls: Line[] = lines.filter((line: Line): boolean => line['event'] === 'agent_call');
	const starts: Line[] = lines.filter((line: Line): boolean => line['event'] === 'agent_start');
	const links: Line[] = lines.filter((line: Line): boolean => line['event'] === 'agent_link');
	expect(calls.map((line: Line): unknown => line['agentType'])).toEqual(['beta', 'gamma']);
	expect(calls[0]?.['callerId']).toBeNull();
	expect(calls[1]?.['callerId']).toBe(starts[0]?.['agentId']);
	for (const call of calls) {
		const link: Line | undefined = links.find(
			(line: Line): boolean => line['toolUseId'] === call['toolUseId'],
		);
		expect(link?.['agentType']).toBe(call['agentType']);
		expect(starts.map((line: Line): unknown => line['agentId'])).toContain(link?.['agentId']);
	}
});

test('US-12: ferramenta que não é Agent não gera linha nem erro', async (): Promise<void> => {
	for (const hook of ['PreToolUse', 'PostToolUse']) {
		send(sandbox, hook, {
			session_id: 'outras-ferramentas',
			tool_name: 'Bash',
			tool_use_id: 'toolu_x',
			tool_input: { command: 'MARCA-comando' },
		});
	}

	expect(await listFiles(sandbox.folder)).toEqual(['collector.mjs']);
});

test('US-12: nenhum prompt, resposta, entrada de ferramenta ou caminho é gravado (RN-07, RNF01)', async (): Promise<void> => {
	const sessions: Set<string> = new Set<string>();
	for (const script of SESSIONS) {
		for (const record of await loadHooks(script.name)) {
			sessions.add(String(record.payload['session_id']));
			const poisoned: Record<string, unknown> = poison(
				{
					...record.payload,
					campo_novo: 'x',
					tool_input: {
						...(record.payload['tool_input'] as Record<string, unknown> | undefined),
						campo_novo: 'x',
					},
				},
				'payload',
				'root',
			) as Record<string, unknown>;
			const payload: Record<string, unknown> = await relocatePayload(
				sandbox,
				poisoned,
				'MARCA-pasta-do-transcript',
			);
			expect(JSON.stringify(payload)).toContain('MARCA-');
			send(sandbox, record.hook, payload);
		}
	}

	let written: number = 0;
	for (const session of sessions) {
		const lines: Line[] = await readEvents(sandbox, session);
		lines.forEach(expectContractLine);
		written += lines.length;
	}
	expect(written).toBe(54);
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

test('US-12: conteúdo grande não vaza e a descrição é cortada em 200 caracteres (RN-07)', async (): Promise<void> => {
	const session: string = 'conteudo-grande';
	const huge: string = 'MARCA-GRANDE '.repeat(100_000);
	send(sandbox, 'UserPromptSubmit', { session_id: session, prompt: huge });
	send(sandbox, 'PreToolUse', {
		session_id: session,
		tool_name: 'Agent',
		tool_use_id: 'toolu_grande',
		tool_input: {
			subagent_type: 'alpha',
			description: `${'d'.repeat(200)}MARCA-APOS-O-LIMITE`,
			prompt: huge,
		},
	});

	const lines: Line[] = await readEvents(sandbox, session);
	lines.forEach(expectContractLine);
	expect(lines[1]?.['description']).toBe('d'.repeat(200));
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

test('US-12: pedido gerado pelo Claude Code é gravado com auto true (RF17, RN-03)', async (): Promise<void> => {
	const session: string = 'pedidos';
	const prompts: string[] = [
		'<task-notification>\n<task-id>abc123</task-id>\nMARCA-aviso\n</task-notification>',
		'MARCA-pedido do usuário',
		'MARCA-explique a marca <task-notification>',
	];
	for (const prompt of prompts) {
		send(sandbox, 'UserPromptSubmit', { session_id: session, prompt });
	}

	const lines: Line[] = await readEvents(sandbox, session);
	lines.forEach(expectContractLine);
	expect(lines.map((line: Line): unknown => line['auto'])).toEqual([true, false, false]);
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

for (const variant of [{}, { agent_type: '' }]) {
	const title: string = 'agent_type' in variant ? 'tipo vazio' : 'tipo ausente';
	test(`US-12: SubagentStop com ${title} é gravado sem agentType`, async (): Promise<void> => {
		const session: string = 'agente-interno';
		send(sandbox, 'SubagentStop', { session_id: session, agent_id: 'interno1', ...variant });

		const lines: Line[] = await readEvents(sandbox, session);
		expect(lines).toHaveLength(1);
		lines.forEach(expectContractLine);
		expect(lines[0]).toMatchObject({ event: 'agent_stop', agentId: 'interno1' });
		expect(lines[0]).not.toHaveProperty('agentType');
	});
}

test('US-12: subagentes em paralelo gravam linhas inteiras no mesmo arquivo', async (): Promise<void> => {
	const session: string = 'paralelo';
	const total: number = 24;
	const codes: (number | null)[] = await Promise.all(
		Array.from({ length: total }, (_: unknown, index: number): Promise<number | null> => {
			const child: ChildProcessWithoutNullStreams = spawn(
				process.execPath,
				[join(sandbox.folder, 'collector.mjs'), 'SubagentStart'],
				{ cwd: sandbox.project, env: hookEnvironment(sandbox) },
			);
			child.stdin.end(
				JSON.stringify({
					session_id: session,
					agent_id: `a${index}`,
					agent_type: 'alpha',
				}),
			);
			return new Promise<number | null>((resolve: (code: number | null) => void): void => {
				child.on('close', resolve);
			});
		}),
	);

	expect(codes).toEqual(Array.from({ length: total }, (): number => 0));
	const lines: Line[] = await readEvents(sandbox, session);
	lines.forEach(expectContractLine);
	expect(new Set(lines.map((line: Line): unknown => line['agentId'])).size).toBe(total);
	expect(lines).toHaveLength(total);
});

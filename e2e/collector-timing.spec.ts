import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
	createSandbox,
	expectContractLine,
	readEvents,
	removeSandbox,
	send,
	type HookRun,
	type Line,
	type Sandbox,
} from './collector-harness';
import { expect, test } from './support';

const SESSION: string = 'tokens';

let sandbox: Sandbox;

test.describe.configure({ mode: 'serial' });

test.beforeEach(async (): Promise<void> => {
	sandbox = await createSandbox();
});

test.afterEach(async (): Promise<void> => {
	await removeSandbox(sandbox);
});

function agentStop(path: string | undefined): Record<string, unknown> {
	return {
		session_id: SESSION,
		agent_id: 'a1',
		agent_type: 'alpha',
		agent_transcript_path: path,
	};
}

async function recorded(): Promise<Line[]> {
	const lines: Line[] = await readEvents(sandbox, SESSION);
	lines.forEach(expectContractLine);
	return lines;
}

test('US-12: evento sem cálculo de tokens termina em menos de 150 ms no p95 (RNF06)', (): void => {
	const session: string = 'tempo';
	const calls: [string, Record<string, unknown>][] = [
		['SessionStart', { session_id: session, source: 'startup' }],
		['UserPromptSubmit', { session_id: session, prompt: 'pedido' }],
		[
			'PreToolUse',
			{
				session_id: session,
				tool_name: 'Agent',
				tool_use_id: 't1',
				tool_input: { subagent_type: 'alpha', description: 'tarefa' },
			},
		],
		['SubagentStart', { session_id: session, agent_id: 'a1', agent_type: 'alpha' }],
		[
			'PostToolUse',
			{
				session_id: session,
				tool_name: 'Agent',
				tool_use_id: 't1',
				tool_input: { subagent_type: 'alpha' },
				tool_response: { agentId: 'a1' },
			},
		],
		['SessionEnd', { session_id: session, reason: 'clear' }],
	];
	const durations: number[] = [];
	for (let round: number = 0; round < 20; round += 1) {
		for (const [hook, payload] of calls) {
			durations.push(send(sandbox, hook, payload).durationMs);
		}
	}

	durations.sort((first: number, second: number): number => first - second);
	const percentile: (rank: number) => number = (rank: number): number =>
		durations[Math.ceil(rank * durations.length) - 1] ?? Number.POSITIVE_INFINITY;
	const report: string = [
		`n=${durations.length}`,
		`p50=${percentile(0.5).toFixed(1)} ms`,
		`p95=${percentile(0.95).toFixed(1)} ms`,
		`máx=${percentile(1).toFixed(1)} ms`,
	].join(' ');
	console.log(`US-12 tempo do coletor: ${report}`);
	test.info().annotations.push({ type: 'medição', description: report });
	expect(percentile(0.95)).toBeLessThan(150);
});

test('US-13: transcript de 20 MB é somado por inteiro em menos de 1 s (RNF06)', async (): Promise<void> => {
	const path: string = join(sandbox.projects, 'grande.jsonl');
	const filler: string = 'x'.repeat(2000);
	const lines: string[] = Array.from({ length: 10_000 }, (_: unknown, index: number): string =>
		JSON.stringify({
			message: {
				id: `msg_${Math.floor(index / 2)}`,
				content: filler,
				usage: {
					input_tokens: 1,
					output_tokens: 2,
					cache_read_input_tokens: 3,
					cache_creation_input_tokens: 4,
				},
			},
		}),
	);
	const content: string = `${lines.join('\n')}\n`;
	expect(Buffer.byteLength(content)).toBeGreaterThan(20 * 1024 * 1024);
	await writeFile(path, content, 'utf8');

	const run: HookRun = send(sandbox, 'SubagentStop', agentStop(path));

	console.log(`US-13 transcript de 20 MB: ${run.durationMs.toFixed(0)} ms`);
	expect((await recorded())[0]).toMatchObject({
		tokens: { input: 5000, output: 10000, cacheRead: 15000, cacheWrite: 20000 },
	});
	expect(run.durationMs).toBeLessThan(1000);
});

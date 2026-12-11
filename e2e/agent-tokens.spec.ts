import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Tokens } from '../src/contract/event';
import {
	createSandbox,
	expectContractLine,
	installTranscript,
	readEvents,
	readLog,
	readWrittenText,
	removeSandbox,
	send,
	type HookRun,
	type Line,
	type Sandbox,
} from './collector-harness';
import { expect, test } from './support';

interface Unreadable {
	title: string;
	prepare: (sandbox: Sandbox) => Promise<string | undefined>;
}

const SESSION: string = 'tokens';
const MAIN_TOTAL: Tokens = { input: 110, output: 365, cacheRead: 4700, cacheWrite: 60 };
const AGENT_TOTAL: Tokens = { input: 17, output: 165, cacheRead: 1900, cacheWrite: 1000 };
const USAGE_LINE: string = '{"message":{"id":"m","usage":{"input_tokens":9}}}\n';
const STALLED_READ: string = [
	"import fs from 'node:fs';",
	"import { syncBuiltinESMExports } from 'node:module';",
	"import { Readable } from 'node:stream';",
	'fs.createReadStream = () => new Readable({ read() {} });',
	'syncBuiltinESMExports();',
].join('\n');

const UNREADABLE: Unreadable[] = [
	{
		title: 'the transcript file does not exist',
		prepare: (sandbox: Sandbox): Promise<string> =>
			Promise.resolve(join(sandbox.projects, 'nao-existe.jsonl')),
	},
	{
		title: 'the transcript path is a folder',
		prepare: async (sandbox: Sandbox): Promise<string> => {
			const path: string = join(sandbox.projects, 'pasta.jsonl');
			await mkdir(path);
			return path;
		},
	},
	{
		title: 'the transcript is outside ~/.claude/projects',
		prepare: async (sandbox: Sandbox): Promise<string> => {
			const path: string = join(sandbox.home, 'fora.jsonl');
			await writeFile(path, USAGE_LINE, 'utf8');
			return path;
		},
	},
	{
		title: 'the transcript is not a .jsonl file',
		prepare: async (sandbox: Sandbox): Promise<string> => {
			const path: string = join(sandbox.projects, 'outro.json');
			await writeFile(path, USAGE_LINE, 'utf8');
			return path;
		},
	},
	{
		title: 'the payload has no transcript path',
		prepare: (): Promise<undefined> => Promise.resolve(undefined),
	},
];

let sandbox: Sandbox;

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

test('should count each agent transcript message.id only once when agent_stop is recorded', async (): Promise<void> => {
	const main: string = await installTranscript(sandbox, 'session.jsonl', 'work/tokens.jsonl');
	const agent: string = await installTranscript(
		sandbox,
		'agent.jsonl',
		'work/tokens/subagents/agent-a1.jsonl',
	);

	send(sandbox, 'SubagentStop', { ...agentStop(agent), transcript_path: main });

	const lines: Line[] = await recorded();
	expect(lines).toHaveLength(1);
	expect(lines[0]).toMatchObject({ event: 'agent_stop', tokens: AGENT_TOTAL });
	expect(lines[0]).not.toHaveProperty('tokensPending');
	expect(await readLog(sandbox)).toBe('');
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

test('should leave subagent lines and files out of the orchestrator tokens when turn_stop is recorded', async (): Promise<void> => {
	const main: string = await installTranscript(sandbox, 'session.jsonl', 'work/tokens.jsonl');
	await installTranscript(sandbox, 'agent.jsonl', 'work/tokens/subagents/agent-a1.jsonl');

	send(sandbox, 'Stop', { session_id: SESSION, transcript_path: main });

	const lines: Line[] = await recorded();
	expect(lines).toHaveLength(1);
	expect(lines[0]).toMatchObject({ event: 'turn_stop', tokens: MAIN_TOTAL });
	expect(lines[0]).not.toHaveProperty('tokensPending');
	expect(await readLog(sandbox)).toBe('');
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

for (const hook of ['SubagentStop', 'Stop']) {
	test(`should record null tokens and tokensPending true when the ${hook} transcript read exceeds 3 s`, async (): Promise<void> => {
		const preload: string = join(sandbox.root, 'stalled-read.mjs');
		await writeFile(preload, STALLED_READ, 'utf8');
		const path: string = await installTranscript(sandbox, 'agent.jsonl', 'work/lento.jsonl');

		const run: HookRun = send(sandbox, hook, { ...agentStop(path), transcript_path: path }, [
			'--import',
			pathToFileURL(preload).href,
		]);

		console.log(`US-13 ${hook} com leitura parada: ${run.durationMs.toFixed(0)} ms`);
		expect(run.durationMs).toBeGreaterThanOrEqual(3000);
		expect(run.durationMs).toBeLessThan(5000);
		const lines: Line[] = await recorded();
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ tokens: null, tokensPending: true });
		expect(await readLog(sandbox)).toMatch(new RegExp(`^\\S+Z ${hook} transcript-timeout\\n$`));
	});
}

for (const unreadable of UNREADABLE) {
	test(`should record null tokens and tokensPending true when ${unreadable.title}`, async (): Promise<void> => {
		const path: string | undefined = await unreadable.prepare(sandbox);

		send(sandbox, 'SubagentStop', agentStop(path));
		send(sandbox, 'Stop', { session_id: SESSION, transcript_path: path });

		const lines: Line[] = await recorded();
		expect(lines.map((line: Line): unknown => line['event'])).toEqual([
			'agent_stop',
			'turn_stop',
		]);
		for (const line of lines) {
			expect(line).toMatchObject({ tokens: null, tokensPending: true });
		}
		expect((await readLog(sandbox)).trim().split('\n')).toHaveLength(2);
	});
}

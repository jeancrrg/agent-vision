import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
	createSandbox,
	expectSilentSuccess,
	hookEnvironment,
	listFiles,
	readLog,
	readWrittenText,
	removeSandbox,
	runHook,
	send,
	type Sandbox,
} from './collector-harness';
import { expect, test } from './support';

interface Failure {
	title: string;
	hook: string;
	input: string;
	log: RegExp;
}

const FAILURES: Failure[] = [
	{
		title: 'the JSON is invalid',
		hook: 'Stop',
		input: '{"session_id":"x","prompt":"MARCA-segredo"',
		log: /^\S+Z Stop SyntaxError\n$/,
	},
	{
		title: 'the input is empty',
		hook: 'SessionStart',
		input: '',
		log: /^\S+Z SessionStart SyntaxError\n$/,
	},
	{
		title: 'the JSON is not an object',
		hook: 'Stop',
		input: '["MARCA-segredo"]',
		log: /^\S+Z Stop invalid-payload\n$/,
	},
	{
		title: 'the hook is unknown',
		hook: 'MARCA-hook',
		input: '{"session_id":"x"}',
		log: /^\S+Z - unknown-hook\n$/,
	},
	{
		title: 'the session is missing',
		hook: 'UserPromptSubmit',
		input: '{"prompt":"MARCA-segredo"}',
		log: /^\S+Z UserPromptSubmit invalid-session\n$/,
	},
	{
		title: 'the session tries to escape the folder',
		hook: 'UserPromptSubmit',
		input: '{"session_id":"../../../MARCA-fora","prompt":"x"}',
		log: /^\S+Z UserPromptSubmit invalid-session\n$/,
	},
];

let sandbox: Sandbox;

test.beforeEach(async (): Promise<void> => {
	sandbox = await createSandbox();
});

test.afterEach(async (): Promise<void> => {
	await removeSandbox(sandbox);
});

for (const failure of FAILURES) {
	test(`should exit with 0, print nothing and log the error when ${failure.title}`, async (): Promise<void> => {
		expectSilentSuccess(runHook(sandbox, failure.hook, failure.input));

		expect(await readLog(sandbox)).toMatch(failure.log);
		expect(await readWrittenText(sandbox)).not.toContain('MARCA');
		expect(await listFiles(sandbox.project)).toEqual([
			'.claude/agent-vision/collector-errors.log',
			'.claude/agent-vision/collector.mjs',
		]);
	});
}

test('should log the error without terminal output when the event cannot be written', async (): Promise<void> => {
	await writeFile(join(sandbox.folder, 'events'), 'ocupado', 'utf8');

	send(sandbox, 'UserPromptSubmit', { session_id: 'sem-escrita', prompt: 'MARCA-segredo' });

	expect(await readLog(sandbox)).toMatch(/^\S+Z UserPromptSubmit [A-Za-z]+\n$/);
	expect(await readWrittenText(sandbox)).not.toContain('MARCA');
});

test('should stay silent when the error log cannot be written', async (): Promise<void> => {
	await mkdir(join(sandbox.folder, 'collector-errors.log'));

	expectSilentSuccess(runHook(sandbox, 'Stop', 'não é JSON'));
});

test('should keep the error log within 1 MB when it is nearly full', async (): Promise<void> => {
	const log: string = join(sandbox.folder, 'collector-errors.log');
	await writeFile(log, 'x'.repeat(1024 * 1024 - 5), 'utf8');

	expectSilentSuccess(runHook(sandbox, 'Stop', 'não é JSON'));

	expect((await stat(log)).size).toBeLessThanOrEqual(1024 * 1024);
	expect(await readLog(sandbox)).toContain('Stop SyntaxError');
});

test('should give up silently within 5 s when stdin never closes', async (): Promise<void> => {
	const started: number = performance.now();
	const child: ChildProcessWithoutNullStreams = spawn(
		process.execPath,
		[join(sandbox.folder, 'collector.mjs'), 'Stop'],
		{ cwd: sandbox.project, env: hookEnvironment(sandbox) },
	);
	let output: string = '';
	child.stdout.on('data', (chunk: Buffer): void => {
		output += chunk.toString();
	});
	child.stderr.on('data', (chunk: Buffer): void => {
		output += chunk.toString();
	});
	child.stdin.write('{"session_id":');

	const code: number | null = await new Promise<number | null>(
		(resolve: (value: number | null) => void): void => {
			child.on('close', resolve);
		},
	);
	const elapsed: number = performance.now() - started;
	child.stdin.destroy();

	console.log(
		`US-12 watchdog: ${elapsed.toFixed(0)} ms; log: ${JSON.stringify(await readLog(sandbox))}`,
	);
	expect(code).toBe(0);
	expect(output).toBe('');
	expect(elapsed).toBeLessThan(5000);
	expect(await readLog(sandbox)).toMatch(/^\S+Z Stop timeout\n$/);
	expect(await readLog(sandbox)).not.toContain('session_id');
});

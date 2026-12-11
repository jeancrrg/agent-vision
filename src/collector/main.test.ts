import {
	spawn,
	spawnSync,
	type ChildProcessWithoutNullStreams,
	type SpawnSyncReturns,
} from 'node:child_process';
import {
	copyFile,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eventSchema } from '../contract';
import {
	assistantLine,
	createWorkspace,
	readLines,
	usage,
	writeTranscript,
	type Workspace,
} from './testing';

let output: string;
let workspace: Workspace;

beforeAll(async (): Promise<void> => {
	output = await mkdtemp(join(tmpdir(), 'agent-vision-bundle-'));
	await build({
		configFile: false,
		logLevel: 'silent',
		build: {
			ssr: join(import.meta.dirname, 'main.ts'),
			outDir: output,
			emptyOutDir: false,
			rolldownOptions: { output: { entryFileNames: 'collector.mjs' } },
		},
	});
}, 60_000);

afterAll(async (): Promise<void> => {
	await rm(output, { recursive: true, force: true });
});

beforeEach(async (): Promise<void> => {
	workspace = await createWorkspace();
	await copyFile(join(output, 'collector.mjs'), join(workspace.folder, 'collector.mjs'));
});

afterEach(async (): Promise<void> => {
	await rm(workspace.root, { recursive: true, force: true });
});

function execute(hook: string, input: string): SpawnSyncReturns<string> {
	return spawnSync(process.execPath, [join(workspace.folder, 'collector.mjs'), hook], {
		input,
		encoding: 'utf8',
		cwd: workspace.root,
		env: { ...process.env, HOME: workspace.home, USERPROFILE: workspace.home },
	});
}

function expectSilentSuccess(result: SpawnSyncReturns<string>): void {
	expect(result.status).toBe(0);
	expect(result.stdout).toBe('');
	expect(result.stderr).toBe('');
}

describe('US-12: collector.mjs executado como hook', () => {
	it('é um único arquivo que só importa módulos node:', async (): Promise<void> => {
		const code: string = await readFile(join(output, 'collector.mjs'), 'utf8');
		const imports: string[] = [
			...code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g),
		].map((match: RegExpExecArray): string => match[1] ?? '');

		expect(await readdir(output)).toEqual(['collector.mjs']);
		expect(imports.length).toBeGreaterThan(0);
		expect(imports.filter((name: string): boolean => !name.startsWith('node:'))).toEqual([]);
	});

	it('grava ao lado do próprio arquivo, soma tokens e não escreve na saída', async (): Promise<void> => {
		const transcript: string = join(workspace.projects, 'work', 's1.jsonl');
		await writeTranscript(transcript, [assistantLine('m1', usage(1, 2, 3, 4), false)]);

		const result: SpawnSyncReturns<string> = execute(
			'Stop',
			JSON.stringify({ session_id: 's1', transcript_path: transcript }),
		);

		expectSilentSuccess(result);
		const lines: Record<string, unknown>[] = await readLines(
			join(workspace.folder, 'events', 's1.jsonl'),
		);
		expect(lines).toHaveLength(1);
		expect(lines[0]?.['tokens']).toEqual({
			input: 1,
			output: 2,
			cacheRead: 3,
			cacheWrite: 4,
		});
		expect(eventSchema.parse(lines[0])).toEqual(lines[0]);
	});

	it('grava ao lado do link quando collector.mjs aponta para fora (RN-14)', async (): Promise<void> => {
		const outside: string = join(workspace.root, 'outside');
		const script: string = join(workspace.folder, 'collector.mjs');
		await mkdir(outside);
		await copyFile(script, join(outside, 'collector.mjs'));
		await rm(script);
		await symlink(join(outside, 'collector.mjs'), script, 'file');

		expectSilentSuccess(execute('SessionEnd', '{"session_id":"s1","reason":"clear"}'));
		expectSilentSuccess(execute('SessionEnd', 'não é JSON'));

		expect(await readdir(outside)).toEqual(['collector.mjs']);
		expect(await readLines(join(workspace.folder, 'events', 's1.jsonl'))).toHaveLength(1);
		expect(await readFile(join(workspace.folder, 'collector-errors.log'), 'utf8')).toContain(
			'SessionEnd SyntaxError',
		);
	});

	it.each([
		['Stop', 'não é JSON'],
		['Stop', ''],
		['Outro', '{}'],
	])('sai com 0 e sem saída em %s com entrada %j', async (hook: string, input: string) => {
		expectSilentSuccess(execute(hook, input));

		expect(await readFile(join(workspace.folder, 'collector-errors.log'), 'utf8')).not.toBe('');
	});
});

interface OpenRun {
	status: number | null;
	output: string;
	elapsedMs: number;
}

const HUNG_FIRST_APPEND: string = [
	"import fs from 'node:fs';",
	"import { syncBuiltinESMExports } from 'node:module';",
	'const original = fs.promises.appendFile;',
	'let calls = 0;',
	'fs.promises.appendFile = (...args) =>',
	'(calls += 1) === 1 ? new Promise(() => setInterval(() => {}, 1000)) : original(...args);',
	'syncBuiltinESMExports();',
].join('\n');

const HUNG_APPEND: string = [
	"import fs from 'node:fs';",
	"import { syncBuiltinESMExports } from 'node:module';",
	'fs.promises.appendFile = () => new Promise(() => {});',
	'syncBuiltinESMExports();',
].join('\n');

async function executeOpen(hook: string, preload?: string): Promise<OpenRun> {
	const nodeArguments: string[] = [];
	if (preload !== undefined) {
		const path: string = join(workspace.root, 'preload.mjs');
		await writeFile(path, preload, 'utf8');
		nodeArguments.push('--import', pathToFileURL(path).href);
	}
	const started: number = performance.now();
	const child: ChildProcessWithoutNullStreams = spawn(
		process.execPath,
		[...nodeArguments, join(workspace.folder, 'collector.mjs'), hook],
		{
			cwd: workspace.root,
			env: { ...process.env, HOME: workspace.home, USERPROFILE: workspace.home },
		},
	);
	let output: string = '';
	child.stdout.on('data', (chunk: Buffer): void => {
		output += chunk.toString();
	});
	child.stderr.on('data', (chunk: Buffer): void => {
		output += chunk.toString();
	});
	child.stdin.write('{"session_id":"SEGREDO-DO-PAYLOAD');
	const status: number | null = await new Promise<number | null>(
		(resolve: (value: number | null) => void): void => {
			child.on('close', resolve);
		},
	);
	const elapsedMs: number = performance.now() - started;
	child.stdin.destroy();
	return { status, output, elapsedMs };
}

async function readErrorLog(): Promise<string> {
	return readFile(join(workspace.folder, 'collector-errors.log'), 'utf8').catch((): string => '');
}

function expectSilentAbort(run: OpenRun): void {
	expect(run.status).toBe(0);
	expect(run.output).toBe('');
	expect(run.elapsedMs).toBeLessThan(5000);
}

describe('US-12: collector.mjs abandonado registra o motivo (RNF11)', () => {
	it('registra timeout quando o stdin nunca fecha', async (): Promise<void> => {
		expectSilentAbort(await executeOpen('Stop'));

		expect(await readErrorLog()).toMatch(/^\S+Z Stop timeout\n$/);
	}, 15_000);

	it('não registra o nome de um hook desconhecido', async (): Promise<void> => {
		expectSilentAbort(await executeOpen('SEGREDO-hook', HUNG_FIRST_APPEND));

		expect(await readErrorLog()).toMatch(/^\S+Z - timeout\n$/);
	}, 15_000);

	it('sai mesmo que a escrita do log trave', async (): Promise<void> => {
		expectSilentAbort(await executeOpen('Stop', HUNG_APPEND));

		expect(await readErrorLog()).toBe('');
	}, 15_000);

	it.each([
		['uncaught-exception', "setTimeout(() => { throw new Error('SEGREDO'); }, 200);"],
		['unhandled-rejection', "setTimeout(() => Promise.reject(new Error('SEGREDO')), 200);"],
	])(
		'registra %s sem a mensagem do erro',
		async (code: string, preload: string) => {
			expectSilentAbort(await executeOpen('Stop', preload));

			expect(await readErrorLog()).toMatch(new RegExp(`^\\S+Z Stop ${code}\\n$`));
		},
		15_000,
	);
});

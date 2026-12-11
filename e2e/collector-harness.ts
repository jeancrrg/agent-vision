import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { eventSchema } from '../src/contract/event';
import { expect } from './support';

export interface Sandbox {
	root: string;
	project: string;
	folder: string;
	home: string;
	projects: string;
}

export interface HookRun {
	status: number | null;
	stdout: string;
	stderr: string;
	durationMs: number;
}

export interface HookRecord {
	hook: string;
	payload: Record<string, unknown>;
}

export type Line = Record<string, unknown>;

const BUNDLE: string = fileURLToPath(new URL('../generated/collector.mjs', import.meta.url));
const FIXTURES: string = fileURLToPath(new URL('../fixtures/', import.meta.url));
const BASE_FIELDS: string[] = [
	'v',
	'id',
	'time',
	'source',
	'collector',
	'session',
	'event',
	'promptId',
	'model',
];
const EVENT_FIELDS: Record<string, string[]> = {
	session_start: ['reason'],
	request: ['auto'],
	agent_call: ['toolUseId', 'agentType', 'callerId', 'description'],
	agent_link: ['toolUseId', 'agentId', 'agentType'],
	agent_start: ['agentId', 'agentType'],
	agent_stop: ['agentId', 'agentType', 'tokens', 'tokensPending'],
	turn_stop: ['tokens', 'tokensPending'],
	session_end: ['reason'],
};

export async function createSandbox(): Promise<Sandbox> {
	const root: string = await mkdtemp(join(tmpdir(), 'agent-vision-e2e-'));
	const project: string = join(root, 'project');
	const folder: string = join(project, '.claude', 'agent-vision');
	const home: string = join(root, 'home');
	const projects: string = join(home, '.claude', 'projects');
	await mkdir(folder, { recursive: true });
	await mkdir(projects, { recursive: true });
	await copyFile(BUNDLE, join(folder, 'collector.mjs'));
	return { root, project, folder, home, projects };
}

export async function removeSandbox(sandbox: Sandbox): Promise<void> {
	await rm(sandbox.root, { recursive: true, force: true });
}

export function hookEnvironment(sandbox: Sandbox): NodeJS.ProcessEnv {
	const inherited: [string, string | undefined][] = Object.entries(process.env).filter(
		([name]: [string, string | undefined]): boolean =>
			!['HOME', 'USERPROFILE'].includes(name.toUpperCase()),
	);
	return { ...Object.fromEntries(inherited), HOME: sandbox.home, USERPROFILE: sandbox.home };
}

export function runHook(
	sandbox: Sandbox,
	hook: string,
	input: string,
	nodeArguments: string[] = [],
): HookRun {
	const started: number = performance.now();
	const result: SpawnSyncReturns<string> = spawnSync(
		process.execPath,
		[...nodeArguments, join(sandbox.folder, 'collector.mjs'), hook],
		{
			input,
			encoding: 'utf8',
			cwd: sandbox.project,
			env: hookEnvironment(sandbox),
			timeout: 15_000,
		},
	);
	return {
		status: result.status,
		stdout: result.stdout,
		stderr: result.stderr,
		durationMs: performance.now() - started,
	};
}

export function expectSilentSuccess(run: HookRun): void {
	expect({ status: run.status, stdout: run.stdout, stderr: run.stderr }).toEqual({
		status: 0,
		stdout: '',
		stderr: '',
	});
}

export function send(
	sandbox: Sandbox,
	hook: string,
	payload: Record<string, unknown>,
	nodeArguments: string[] = [],
): HookRun {
	const run: HookRun = runHook(sandbox, hook, JSON.stringify(payload), nodeArguments);
	expectSilentSuccess(run);
	return run;
}

async function readText(path: string): Promise<string> {
	return readFile(path, 'utf8').catch((error: NodeJS.ErrnoException): string => {
		if (error.code === 'ENOENT') {
			return '';
		}
		throw error;
	});
}

export async function readEvents(sandbox: Sandbox, session: string): Promise<Line[]> {
	const text: string = await readText(join(sandbox.folder, 'events', `${session}.jsonl`));
	return text
		.split('\n')
		.filter((line: string): boolean => line !== '')
		.map((line: string): Line => JSON.parse(line) as Line);
}

export async function readLog(sandbox: Sandbox): Promise<string> {
	return readText(join(sandbox.folder, 'collector-errors.log'));
}

export function expectContractLine(line: Line): void {
	expect(eventSchema.safeParse(line).error?.issues ?? [], JSON.stringify(line)).toEqual([]);
	const allowed: string[] = [...BASE_FIELDS, ...(EVENT_FIELDS[String(line['event'])] ?? [])];
	expect(
		Object.keys(line).filter((field: string): boolean => !allowed.includes(field)),
		`campos fora da RN-07 em ${String(line['event'])}`,
	).toEqual([]);
}

export async function listFiles(root: string): Promise<string[]> {
	const entries: { name: string; parentPath: string; isFile(): boolean }[] = await readdir(root, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((entry: { isFile(): boolean }): boolean => entry.isFile())
		.map((entry: { name: string; parentPath: string }): string =>
			relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'),
		)
		.sort();
}

export async function readWrittenText(sandbox: Sandbox): Promise<string> {
	const files: string[] = (await listFiles(sandbox.folder)).filter(
		(file: string): boolean => file !== 'collector.mjs',
	);
	const contents: string[] = await Promise.all(
		files.map((file: string): Promise<string> => readText(join(sandbox.folder, file))),
	);
	return [...files, ...contents].join('\n');
}

export async function loadHooks(name: string): Promise<HookRecord[]> {
	const text: string = await readFile(join(FIXTURES, 'hooks', 'win32', `${name}.jsonl`), 'utf8');
	return text
		.split('\n')
		.filter((line: string): boolean => line.trim() !== '')
		.map((line: string): HookRecord => JSON.parse(line) as HookRecord);
}

export async function installTranscript(
	sandbox: Sandbox,
	fixture: string,
	target: string,
): Promise<string> {
	const path: string = join(sandbox.projects, target);
	await mkdir(dirname(path), { recursive: true });
	await copyFile(join(FIXTURES, 'transcripts', fixture), path);
	return path;
}

export async function relocatePayload(
	sandbox: Sandbox,
	payload: Record<string, unknown>,
	directory: string = '-work-sandbox',
): Promise<Record<string, unknown>> {
	const session: string = String(payload['session_id']);
	const moved: Record<string, unknown> = { ...payload };
	if ('transcript_path' in payload) {
		moved['transcript_path'] = await installTranscript(
			sandbox,
			'session.jsonl',
			join(directory, `${session}.jsonl`),
		);
	}
	if ('agent_transcript_path' in payload) {
		moved['agent_transcript_path'] = await installTranscript(
			sandbox,
			'agent.jsonl',
			join(directory, session, 'subagents', `agent-${String(payload['agent_id'])}.jsonl`),
		);
	}
	return moved;
}

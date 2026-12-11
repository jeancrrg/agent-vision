import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { COLLECTOR_VERSION } from '../src/contract/version';
import {
	createSandbox,
	expectContractLine,
	expectSilentSuccess,
	hookEnvironment,
	listFiles,
	loadHooks,
	readEvents,
	readLog,
	relocatePayload,
	removeSandbox,
	type HookRecord,
	type Line,
	type Sandbox,
} from './collector-harness';
import {
	COLLECTOR,
	createProject,
	HOOK_NAMES,
	install,
	loadSettings,
	ownHandlers,
	SETTINGS,
	snapshot,
	type Group,
	type Handler,
	type Project,
	type Settings,
} from './monitoring-harness';
import { expect, test } from './support';

const EVENT_OF: Record<string, string> = {
	SessionStart: 'session_start',
	UserPromptSubmit: 'request',
	PreToolUse: 'agent_call',
	PostToolUse: 'agent_link',
	SubagentStart: 'agent_start',
	SubagentStop: 'agent_stop',
	Stop: 'turn_stop',
	SessionEnd: 'session_end',
};
const SESSIONS: readonly string[] = [
	's1-simple',
	's2-parallel',
	's3-background',
	's4-nested',
	's5-interrupted',
];

let sandbox: Sandbox;

test.beforeEach(async (): Promise<void> => {
	sandbox = await createSandbox();
	await rm(sandbox.folder, { recursive: true });
});

test.afterEach(async (): Promise<void> => {
	await removeSandbox(sandbox);
});

async function exportToDisk(target: Project): Promise<Settings> {
	const claude: string = join(sandbox.project, '.claude');
	for (const [path, content] of Object.entries(await snapshot(target.folder))) {
		const destination: string = join(claude, path);
		if (path.endsWith('/')) {
			await mkdir(destination, { recursive: true });
		} else {
			await mkdir(dirname(destination), { recursive: true });
			await writeFile(destination, content);
		}
	}
	return JSON.parse(await readFile(join(claude, SETTINGS), 'utf8')) as Settings;
}

function registeredFor(settings: Settings, record: HookRecord): Handler[] {
	const tool: unknown = record.payload['tool_name'];
	const groups: Group[] = (settings.hooks?.[record.hook] ?? []).filter(
		(group: Group): boolean => group.matcher === undefined || group.matcher === tool,
	);
	return ownHandlers({ hooks: { [record.hook]: groups } });
}

function runRegistered(handler: Handler, payload: Record<string, unknown>): void {
	expect(handler.type).toBe('command');
	expect(handler.command).toBe('node');
	const args: string[] = (handler.args ?? []).map((argument: string): string =>
		argument.replace('${CLAUDE_PROJECT_DIR}', sandbox.project),
	);
	const result: SpawnSyncReturns<string> = spawnSync(process.execPath, args, {
		input: JSON.stringify(payload),
		encoding: 'utf8',
		cwd: sandbox.home,
		env: hookEnvironment(sandbox),
		timeout: (handler.timeout ?? 0) * 1000,
	});
	expectSilentSuccess({
		status: result.status,
		stdout: result.stdout,
		stderr: result.stderr,
		durationMs: 0,
	});
}

async function replay(settings: Settings, name: string): Promise<void> {
	const records: HookRecord[] = await loadHooks(name);
	const session: string = String(records[0]?.payload['session_id']);
	const expected: string[] = [];
	for (const record of records) {
		const handlers: Handler[] = registeredFor(settings, record);
		const isOtherTool: boolean =
			record.hook.endsWith('ToolUse') && record.payload['tool_name'] !== 'Agent';
		expect(handlers, record.hook).toHaveLength(isOtherTool ? 0 : 1);
		if (!isOtherTool) {
			expected.push(EVENT_OF[record.hook]!);
		}
		const payload: Record<string, unknown> = await relocatePayload(sandbox, record.payload);
		for (const handler of handlers) {
			runRegistered(handler, payload);
		}
	}

	const lines: Line[] = await readEvents(sandbox, session);
	expect(lines.map((line: Line): unknown => line['event'])).toEqual(expected);
	lines.forEach(expectContractLine);
	for (const line of lines) {
		expect(line['collector']).toBe(COLLECTOR_VERSION);
		if (line['event'] === 'agent_stop' || line['event'] === 'turn_stop') {
			expect(line['tokens']).not.toBeNull();
		}
	}
}

for (const name of SESSIONS) {
	test(`should record session ${name} with the installed collector when the settings.json commands run`, async (): Promise<void> => {
		const target: Project = await createProject({
			[SETTINGS]: await loadSettings('third-party'),
		});
		await install(target);
		const settings: Settings = await exportToDisk(target);

		await replay(settings, name);

		expect(await readLog(sandbox)).toBe('');
		expect(await listFiles(sandbox.project)).toContain(`.claude/${COLLECTOR}`);
	});
}

test('should install exactly the hooks that the collector can record', async (): Promise<void> => {
	const target: Project = await createProject();
	await install(target);
	const settings: Settings = await exportToDisk(target);

	expect(Object.keys(settings.hooks ?? {}).sort()).toEqual([...HOOK_NAMES].sort());
	expect(Object.keys(EVENT_OF).sort()).toEqual([...HOOK_NAMES].sort());
	for (const [hook, groups] of Object.entries(settings.hooks ?? {})) {
		expect(
			groups.flatMap((group: Group): string[] =>
				group.hooks.map((handler: Handler): string => handler.args?.at(-1) ?? ''),
			),
		).toEqual([hook]);
	}
});

test('should record the app version through the registered commands when an old collector is updated', async (): Promise<void> => {
	const target: Project = await createProject();
	await install(target);
	await target.folder.writeText(COLLECTOR, '// agent-vision collector 0.9.0\nprocess.exit(1);\n');
	await install(target);
	const settings: Settings = await exportToDisk(target);

	await replay(settings, 's1-simple');

	expect(await readLog(sandbox)).toBe('');
});

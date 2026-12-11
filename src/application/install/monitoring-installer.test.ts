import { describe, expect, it } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../../adapters/fs-memory/memory-project-folder';
import { COLLECTOR_VERSION } from '../../contract/version';
import { InvalidEncodingError } from '../../domain/utf8-text';
import { createMonitoringInstaller } from './monitoring-installer';
import type {
	ApplyResult,
	ChangePlan,
	DiffLine,
	FileChange,
	MonitoringInstaller,
	MonitoringState,
	PlanResult,
} from './types';

const SETTINGS: string = 'settings.json';
const COLLECTOR_PATH: string = 'agent-vision/collector.mjs';
const BACKUP: string = 'agent-vision/settings.json.agent-vision.bak';
const GITIGNORE: string = 'agent-vision/.gitignore';
const LOG: string = 'agent-vision/collector-errors.log';
const IGNORED: string[] = ['events/', 'collector-errors.log', 'settings.json.agent-vision.bak'];
const HOOKS: string[] = [
	'SessionStart',
	'UserPromptSubmit',
	'PreToolUse',
	'PostToolUse',
	'SubagentStart',
	'SubagentStop',
	'Stop',
	'SessionEnd',
];

const collectorOf = (version: string): string =>
	`// agent-vision collector ${version}\nprocess.exit(0);\n`;
const COLLECTOR: string = collectorOf(COLLECTOR_VERSION);

interface Project {
	folder: MemoryProjectFolder;
	installer: MonitoringInstaller;
}

interface Handler {
	type: string;
	command: string;
	args?: string[];
	timeout?: number;
}

interface Group {
	matcher?: string;
	hooks: Handler[];
}

interface Settings {
	hooks?: Record<string, Group[]>;
	[key: string]: unknown;
}

function project(files: Record<string, string> = {}): Project {
	const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', files);
	return { folder, installer: createMonitoringInstaller(folder, COLLECTOR) };
}

function planOf(result: PlanResult): ChangePlan {
	if (result.status !== 'ready') throw new Error(`prévia não gerada: ${result.status}`);
	return result.plan;
}

async function install({ installer }: Project, lines?: string[]): Promise<ApplyResult> {
	const plan: ChangePlan = planOf(await installer.planInstall());
	return installer.apply(plan, { gitignoreLines: lines ?? plan.gitignoreLines });
}

async function uninstall(
	{ installer }: Project,
	deleteHistory: boolean = false,
): Promise<ApplyResult> {
	const plan: ChangePlan = planOf(await installer.planRemoval({ deleteHistory }));
	return installer.apply(plan, { gitignoreLines: [] });
}

async function settingsOf({ folder }: Project): Promise<Settings> {
	return JSON.parse((await folder.readText(SETTINGS)) ?? 'null') as Settings;
}

function ownCount(settings: Settings): number {
	return Object.values(settings.hooks ?? {})
		.flat()
		.flatMap((group: Group) => group.hooks)
		.filter((handler: Handler) =>
			JSON.stringify(handler).includes('.claude/agent-vision/collector.mjs'),
		).length;
}

async function snapshot(folder: MemoryProjectFolder): Promise<Record<string, string | null>> {
	const paths: string[] = [SETTINGS, COLLECTOR_PATH, BACKUP, GITIGNORE, LOG];
	const contents: (string | null)[] = await Promise.all(
		paths.map((path: string) => folder.readText(path)),
	);
	return Object.fromEntries(paths.map((path: string, i: number) => [path, contents[i] ?? null]));
}

const thirdParty: string = `{
	"permissions": {
		"allow": ["Bash(npm run test)"]
	},
	"hooks": {
		"PreToolUse": [
			{
				"matcher": "Bash",
				"hooks": [{ "type": "command", "command": "guard.sh" }]
			}
		],
		"Stop": [
			{
				"hooks": [
					{
						"type": "command",
						"command": "notify"
					}
				]
			}
		],
		"Notification": [
			{ "hooks": [{ "type": "command", "command": "beep" }] }
		]
	},
	"model": "sonnet"
}
`;

const otherSettings: string = `{
	"permissions": {
		"deny": []
	},
	"env": {}
}
`;

const spaced: string = thirdParty.replaceAll('\t', '  ');
const windows: string = thirdParty.replaceAll('\n', '\r\n');

describe('MonitoringInstaller installation', (): void => {
	it('should report not installed when the project is empty', async (): Promise<void> => {
		const { installer }: Project = project();
		await expect(installer.describe()).resolves.toEqual({
			status: 'not_installed',
			installedVersion: null,
			appVersion: COLLECTOR_VERSION,
			problems: [],
		});
	});

	it('should list files, diff and .gitignore lines in the preview without writing', async (): Promise<void> => {
		const { folder, installer }: Project = project();
		const plan: ChangePlan = planOf(await installer.planInstall());
		expect(plan.kind).toBe('install');
		expect(plan.settingsBefore).toBeNull();
		expect(plan.files).toEqual([
			{ path: COLLECTOR_PATH, action: 'create' },
			{ path: 'agent-vision/events', action: 'create' },
			{ path: GITIGNORE, action: 'create' },
			{ path: SETTINGS, action: 'create' },
		]);
		expect(plan.gitignoreLines).toEqual(IGNORED);
		expect(plan.settings?.diff.every((line: DiffLine) => line.kind === 'added')).toBe(true);
		await expect(folder.list('')).resolves.toEqual([]);
	});

	it('should register the eight hooks with a command that runs without a shell', async (): Promise<void> => {
		const target: Project = project();
		const result: ApplyResult = await install(target);
		const settings: Settings = await settingsOf(target);
		expect(Object.keys(settings.hooks ?? {})).toEqual(HOOKS);
		for (const hook of HOOKS) {
			const matcher: object =
				hook === 'PreToolUse' || hook === 'PostToolUse' ? { matcher: 'Agent' } : {};
			expect(settings.hooks?.[hook]).toEqual([
				{
					...matcher,
					hooks: [
						{
							type: 'command',
							command: 'node',
							args: [
								'${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs',
								hook,
							],
							timeout: 5,
						},
					],
				},
			]);
		}
		expect(result).toMatchObject({
			status: 'applied',
			state: { status: 'installed', installedVersion: COLLECTOR_VERSION, problems: [] },
		});
		await expect(target.folder.readText(COLLECTOR_PATH)).resolves.toBe(COLLECTOR);
		await expect(target.folder.readText(GITIGNORE)).resolves.toBe(`${IGNORED.join('\n')}\n`);
		await expect(target.folder.list('agent-vision')).resolves.toContainEqual({
			name: 'events',
			kind: 'directory',
		});
		await expect(target.folder.readText(BACKUP)).resolves.toBeNull();
	});

	it.each([
		['empty', ''],
		['empty object', '{}'],
		['with third-party hooks', thirdParty],
		['with other settings', otherSettings],
		['indented with 2 spaces', spaced],
		['with CRLF', windows],
		['on a single line', '{"model":"sonnet","hooks":{"Stop":[{"hooks":[]}]}}'],
	])(
		'should preserve the content and back up settings.json: %s',
		async (_: string, original: string): Promise<void> => {
			const target: Project = project({ [SETTINGS]: original });
			const plan: ChangePlan = planOf(await target.installer.planInstall());
			expect(plan.files).toContainEqual({ path: BACKUP, action: 'create' });
			expect(plan.files).toContainEqual({ path: SETTINGS, action: 'update' });
			await install(target);

			const before: Settings = JSON.parse(original || '{}') as Settings;
			const after: Settings = await settingsOf(target);
			expect(ownCount(after)).toBe(8);
			expect({ ...after, hooks: undefined }).toEqual({ ...before, hooks: undefined });
			for (const [event, groups] of Object.entries(before.hooks ?? {})) {
				expect(after.hooks?.[event]?.slice(-groups.length)).toEqual(groups);
			}
			await expect(target.folder.readText(BACKUP)).resolves.toBe(original);
		},
	);

	it.each([
		['with tabs', thirdParty],
		['with 2 spaces', spaced],
		['with CRLF', windows],
		['with other settings', otherSettings],
	])(
		'should only add lines in the diff for a file %s',
		async (_: string, original: string): Promise<void> => {
			const { installer }: Project = project({ [SETTINGS]: original });
			const plan: ChangePlan = planOf(await installer.planInstall());
			const removed: DiffLine[] =
				plan.settings?.diff.filter((line: DiffLine) => line.kind === 'removed') ?? [];
			expect(removed).toEqual([]);
		},
	);

	it('should keep the indentation and line ending of the file', async (): Promise<void> => {
		const two: Project = project({ [SETTINGS]: spaced });
		await install(two);
		const text: string = (await two.folder.readText(SETTINGS)) ?? '';
		expect(text).not.toContain('\t');
		expect(text).toContain('\n      {\n        "hooks": [\n');

		const crlf: Project = project({ [SETTINGS]: windows });
		await install(crlf);
		const converted: string = (await crlf.folder.readText(SETTINGS)) ?? '';
		expect(converted.replaceAll('\r\n', '')).not.toContain('\n');
	});

	it('should not duplicate entries when installed twice', async (): Promise<void> => {
		const target: Project = project({ [SETTINGS]: thirdParty });
		await install(target);
		await expect(target.installer.planInstall()).resolves.toEqual({
			status: 'nothing_to_do',
		});
		expect(ownCount(await settingsOf(target))).toBe(8);
	});

	it('should add only the missing hook', async (): Promise<void> => {
		const target: Project = project();
		await install(target);
		const settings: Settings = await settingsOf(target);
		delete settings.hooks?.['Stop'];
		await target.folder.writeText(SETTINGS, JSON.stringify(settings, null, '\t'));

		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'problem',
			problems: [{ kind: 'missing_hooks', hooks: ['Stop'] }],
		});
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		expect(plan.kind).toBe('update');
		expect(plan.files).toEqual([
			{ path: BACKUP, action: 'create' },
			{ path: SETTINGS, action: 'update' },
		]);
		await install(target);
		expect(ownCount(await settingsOf(target))).toBe(8);
	});

	it('should replace an outdated own entry without touching third-party ones', async (): Promise<void> => {
		const stale: Settings = {
			hooks: {
				PreToolUse: [
					{
						matcher: 'Bash',
						hooks: [
							{ type: 'command', command: 'guard.sh' },
							{
								type: 'command',
								command: 'node .claude/agent-vision/collector.mjs PreToolUse',
							},
						],
					},
				],
			},
		};
		const target: Project = project({ [SETTINGS]: JSON.stringify(stale, null, '\t') });
		await install(target);
		const settings: Settings = await settingsOf(target);
		expect(ownCount(settings)).toBe(8);
		expect(settings.hooks?.['PreToolUse']?.[1]).toEqual({
			matcher: 'Bash',
			hooks: [{ type: 'command', command: 'guard.sh' }],
		});
	});

	it.each([
		['{\n\t"model": "x",\n}', 3],
		['{\n\t"hooks": {\n\t\t"Stop": [] "a"\n\t}\n}', 3],
		['[]', 1],
		['{\n\t"hooks": []\n}', 2],
		['{\n\t"hooks": null\n}', 2],
		['{\n\t"hooks": {\n\t\t"Stop": {}\n\t}\n}', 3],
		['{\n\t"hooks": {\n\t\t"Stop": [\n\t\t\t1\n\t\t]\n\t}\n}', 4],
		['{\n\t"hooks": {\n\t\t"Stop": [\n\t\t\t{ "hooks": "x" }\n\t\t]\n\t}\n}', 4],
		['{\n\t"hooks": {},\n\t"hooks": {}\n}', 3],
		['{\n\t"hooks": {\n\t\t"Stop": [],\n\t\t"Stop": []\n\t}\n}', 4],
	])(
		'should block installation and removal of %j at line %i',
		async (text: string, line: number): Promise<void> => {
			const { folder, installer }: Project = project({
				[SETTINGS]: text,
				[COLLECTOR_PATH]: COLLECTOR,
			});
			const invalid: object = { status: 'invalid_settings', line };
			await expect(installer.planInstall()).resolves.toMatchObject(invalid);
			await expect(installer.planRemoval({ deleteHistory: true })).resolves.toMatchObject(
				invalid,
			);
			await expect(installer.describe()).resolves.toMatchObject({
				status: 'problem',
				problems: [{ kind: 'invalid_settings', line }],
			});
			await expect(folder.list('agent-vision')).resolves.toHaveLength(1);
		},
	);

	it.each([
		['changed', '{\n\t"model": "opus"\n}\n'],
		['was corrupted', '{'],
	])(
		'should cancel without writing when settings.json %s after the preview',
		async (_: string, changed: string): Promise<void> => {
			const { folder, installer }: Project = project({ [SETTINGS]: otherSettings });
			const plan: ChangePlan = planOf(await installer.planInstall());
			await folder.writeText(SETTINGS, changed);
			const before: Record<string, string | null> = await snapshot(folder);

			const result: ApplyResult = await installer.apply(plan, {
				gitignoreLines: plan.gitignoreLines,
			});

			expect(result.status).toBe('settings_changed');
			if (result.status !== 'settings_changed') return;
			expect(result.result).toEqual(await installer.planInstall());
			await expect(snapshot(folder)).resolves.toEqual(before);
			await expect(folder.list('agent-vision')).resolves.toEqual([]);
		},
	);

	it('should cancel when settings.json appeared after the preview', async (): Promise<void> => {
		const { folder, installer }: Project = project();
		const plan: ChangePlan = planOf(await installer.planInstall());
		await folder.writeText(SETTINGS, '{}');
		await expect(installer.apply(plan, { gitignoreLines: [] })).resolves.toMatchObject({
			status: 'settings_changed',
		});
		await expect(folder.readText(COLLECTOR_PATH)).resolves.toBeNull();
	});

	it('should not overwrite settings.json when it changed during the write', async (): Promise<void> => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', {
			[SETTINGS]: '{}',
		});
		const installer: MonitoringInstaller = createMonitoringInstaller(
			{
				...folder,
				createDirectory: async (path: string): Promise<void> => {
					await folder.createDirectory(path);
					await folder.writeText(SETTINGS, otherSettings);
				},
			},
			COLLECTOR,
		);
		const plan: ChangePlan = planOf(await installer.planInstall());
		await expect(installer.apply(plan, { gitignoreLines: [] })).resolves.toMatchObject({
			status: 'settings_changed',
		});
		await expect(folder.readText(SETTINGS)).resolves.toBe(otherSettings);
	});

	it('should write backup, collector, events and .gitignore before settings.json', async (): Promise<void> => {
		const { target, calls }: Recorded = recorded({ [SETTINGS]: '{}' });
		await install(target);
		expect(calls).toEqual([
			`write ${BACKUP}`,
			`write ${COLLECTOR_PATH}`,
			'mkdir agent-vision/events',
			`write ${GITIGNORE}`,
			`write ${SETTINGS}`,
		]);
	});

	it('should append to .gitignore only the selected lines that are missing', async (): Promise<void> => {
		const target: Project = project({ [GITIGNORE]: 'meu.txt\r\nevents/' });
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		expect(plan.gitignoreLines).toEqual(IGNORED.slice(1));
		expect(plan.files).toContainEqual({ path: GITIGNORE, action: 'update' });
		await install(target, ['collector-errors.log', 'qualquer-outra']);
		await expect(target.folder.readText(GITIGNORE)).resolves.toBe(
			'meu.txt\r\nevents/\r\ncollector-errors.log\r\n',
		);
	});

	it('should not create .gitignore when every line is unselected', async (): Promise<void> => {
		const target: Project = project();
		await install(target, []);
		await expect(target.folder.readText(GITIGNORE)).resolves.toBeNull();
		await expect(target.installer.planInstall()).resolves.toEqual({
			status: 'nothing_to_do',
		});
	});
});

interface Recorded {
	target: Project;
	calls: string[];
}

function recorded(files: Record<string, string>): Recorded {
	const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', files);
	const calls: string[] = [];
	const installer: MonitoringInstaller = createMonitoringInstaller(
		{
			...folder,
			writeText: (path: string, content: string): Promise<void> => {
				calls.push(`write ${path}`);
				return folder.writeText(path, content);
			},
			createDirectory: (path: string): Promise<void> => {
				calls.push(`mkdir ${path}`);
				return folder.createDirectory(path);
			},
			remove: (path: string): Promise<void> => {
				calls.push(`remove ${path}`);
				return folder.remove(path);
			},
		},
		COLLECTOR,
	);
	return { target: { folder, installer }, calls };
}

describe('MonitoringInstaller collector update', (): void => {
	async function installed(version: string): Promise<Project> {
		const target: Project = project();
		await install(target);
		await target.folder.writeText(COLLECTOR_PATH, collectorOf(version));
		return target;
	}

	it('should report outdated and replace only the collector when the installed version is lower', async (): Promise<void> => {
		const target: Project = await installed('0.9.0');
		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'outdated',
			installedVersion: '0.9.0',
			appVersion: COLLECTOR_VERSION,
		});
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		expect(plan.kind).toBe('update');
		expect(plan.settings).toBeNull();
		expect(plan.files).toEqual([{ path: COLLECTOR_PATH, action: 'update' }]);
		await install(target);
		await expect(target.folder.readText(COLLECTOR_PATH)).resolves.toBe(COLLECTOR);
	});

	it('should never downgrade a newer collector or its hooks', async (): Promise<void> => {
		const target: Project = await installed('9.0.0');
		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'installed',
			installedVersion: '9.0.0',
		});
		await expect(target.installer.planInstall()).resolves.toEqual({
			status: 'nothing_to_do',
		});

		const settings: Settings = await settingsOf(target);
		const stop: Handler | undefined = settings.hooks?.['Stop']?.[0]?.hooks[0];
		stop?.args?.push('--novo');
		delete settings.hooks?.['SessionEnd'];
		await target.folder.writeText(SETTINGS, JSON.stringify(settings, null, '\t'));
		await install(target);

		await expect(target.folder.readText(COLLECTOR_PATH)).resolves.toBe(collectorOf('9.0.0'));
		const after: Settings = await settingsOf(target);
		expect(after.hooks?.['Stop']?.[0]?.hooks[0]?.args?.at(-1)).toBe('--novo');
		expect(ownCount(after)).toBe(8);
	});

	it('should not downgrade when a newer collector appeared after the preview', async (): Promise<void> => {
		const target: Project = await installed('0.9.0');
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		await target.folder.writeText(COLLECTOR_PATH, collectorOf('9.0.0'));
		await target.installer.apply(plan, { gitignoreLines: [] });
		await expect(target.folder.readText(COLLECTOR_PATH)).resolves.toBe(collectorOf('9.0.0'));
	});

	it.each([
		['is missing', null, 'missing_collector'],
		['has no version', 'x();\n', 'unknown_collector'],
	])(
		'should report a problem that installing fixes when the collector %s',
		async (_: string, content: string | null, kind: string): Promise<void> => {
			const target: Project = await installed(COLLECTOR_VERSION);
			if (content === null) await target.folder.remove(COLLECTOR_PATH);
			else await target.folder.writeText(COLLECTOR_PATH, content);
			await expect(target.installer.describe()).resolves.toMatchObject({
				status: 'problem',
				problems: [{ kind }],
			});
			await install(target);
			const state: MonitoringState = await target.installer.describe();
			expect(state.status).toBe('installed');
		},
	);
});

describe('MonitoringInstaller removal', (): void => {
	it.each([
		['{}', '{}'],
		['empty object with trailing newline', '{}\n'],
		['with third-party hooks', thirdParty],
		['with other settings', otherSettings],
		['with 2 spaces', spaced],
		['with CRLF', windows],
		['without trailing newline', thirdParty.trimEnd()],
		['on a single line', '{"model":"sonnet","hooks":{"Stop":[{"hooks":[]}]}}'],
	])(
		'should restore the original text after install and removal: %s',
		async (_: string, original: string): Promise<void> => {
			const target: Project = project({ [SETTINGS]: original });
			await install(target);
			await uninstall(target);
			await expect(target.folder.readText(SETTINGS)).resolves.toBe(original);
		},
	);

	it('should back up, write settings.json before deleting and keep the history', async (): Promise<void> => {
		const { target, calls }: Recorded = recorded({ [SETTINGS]: thirdParty });
		await install(target);
		const installedText: string = (await target.folder.readText(SETTINGS)) ?? '';
		await target.folder.writeText('agent-vision/events/s1.jsonl', '{}\n');
		await target.folder.writeText(LOG, 'erro\n');
		calls.length = 0;

		const plan: ChangePlan = planOf(
			await target.installer.planRemoval({ deleteHistory: false }),
		);
		expect(plan.kind).toBe('remove');
		expect(plan.gitignoreLines).toEqual([]);
		expect(plan.files).toEqual([
			{ path: BACKUP, action: 'update' },
			{ path: SETTINGS, action: 'update' },
			{ path: COLLECTOR_PATH, action: 'delete' },
		]);
		await expect(target.installer.apply(plan, { gitignoreLines: [] })).resolves.toMatchObject({
			status: 'applied',
			state: { status: 'not_installed' },
		});

		expect(calls).toEqual([`write ${BACKUP}`, `write ${SETTINGS}`, `remove ${COLLECTOR_PATH}`]);
		await expect(target.folder.readText(BACKUP)).resolves.toBe(installedText);
		await expect(target.folder.readText('agent-vision/events/s1.jsonl')).resolves.toBe('{}\n');
		await expect(target.folder.readText(LOG)).resolves.toBe('erro\n');
		await expect(target.folder.readText(GITIGNORE)).resolves.not.toBeNull();
	});

	it('should delete the history but keep backup and .gitignore when requested', async (): Promise<void> => {
		const target: Project = project({ [SETTINGS]: '{}' });
		await install(target);
		await target.folder.writeText('agent-vision/events/s1.jsonl', '{}\n');
		await target.folder.writeText(LOG, 'erro\n');
		await uninstall(target, true);
		await expect(target.folder.list('agent-vision')).resolves.toEqual([
			{ name: '.gitignore', kind: 'file' },
			{ name: 'settings.json.agent-vision.bak', kind: 'file' },
		]);
	});

	it('should remove the agent-vision folder when it becomes empty', async (): Promise<void> => {
		const target: Project = project({ [COLLECTOR_PATH]: COLLECTOR });
		await target.folder.createDirectory('agent-vision/events');
		const plan: ChangePlan = planOf(
			await target.installer.planRemoval({ deleteHistory: true }),
		);
		expect(plan.files.map((file: FileChange) => file.path)).toEqual([
			COLLECTOR_PATH,
			'agent-vision/events',
			'agent-vision',
		]);
		await target.installer.apply(plan, { gitignoreLines: [] });
		await expect(target.folder.list('')).resolves.toEqual([]);
	});

	it('should remove only the own entry from a mixed group under any hook', async (): Promise<void> => {
		const mixed: Settings = {
			hooks: {
				Notification: [
					{
						hooks: [
							{
								type: 'command',
								command: 'node',
								args: ['x/.claude/agent-vision/collector.mjs', 'Notification'],
							},
							{ type: 'command', command: 'beep' },
						],
					},
				],
			},
		};
		const target: Project = project({ [SETTINGS]: JSON.stringify(mixed) });
		await uninstall(target);
		await expect(settingsOf(target)).resolves.toEqual({
			hooks: { Notification: [{ hooks: [{ type: 'command', command: 'beep' }] }] },
		});
	});

	it.each<[string, Handler]>([
		['in command', { type: 'command', command: `tail .claude/${LOG}` }],
		['in args', { type: 'command', command: 'tail', args: [`.claude/${LOG}`] }],
	])(
		'should not treat a third-party hook as its own when it reads the collector log %s',
		async (_: string, handler: Handler): Promise<void> => {
			const original: string = JSON.stringify({ hooks: { Stop: [{ hooks: [handler] }] } });
			const target: Project = project({ [SETTINGS]: original });
			await expect(target.installer.describe()).resolves.toMatchObject({
				status: 'not_installed',
			});
			await expect(target.installer.planRemoval({ deleteHistory: false })).resolves.toEqual({
				status: 'nothing_to_do',
			});

			await install(target);
			const installed: Settings = await settingsOf(target);
			expect(ownCount(installed)).toBe(8);
			expect(installed.hooks?.['Stop']?.at(-1)).toEqual({ hooks: [handler] });

			await uninstall(target);
			await expect(target.folder.readText(SETTINGS)).resolves.toBe(original);
		},
	);

	it('should have nothing to do when nothing is installed', async (): Promise<void> => {
		const { installer }: Project = project({ [SETTINGS]: thirdParty });
		await expect(installer.planRemoval({ deleteHistory: true })).resolves.toEqual({
			status: 'nothing_to_do',
		});
	});

	it('should cancel without deleting when settings.json changed after the preview', async (): Promise<void> => {
		const target: Project = project();
		await install(target);
		await target.folder.writeText(LOG, 'erro\n');
		const plan: ChangePlan = planOf(
			await target.installer.planRemoval({ deleteHistory: true }),
		);
		await target.folder.writeText(SETTINGS, otherSettings);
		const before: Record<string, string | null> = await snapshot(target.folder);

		const result: ApplyResult = await target.installer.apply(plan, { gitignoreLines: [] });

		expect(result.status).toBe('settings_changed');
		if (result.status !== 'settings_changed') return;
		expect(result.result).toEqual(await target.installer.planRemoval({ deleteHistory: true }));
		await expect(snapshot(target.folder)).resolves.toEqual(before);
	});
});

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
const BOM: number[] = [0xef, 0xbb, 0xbf];
const withBom = (text: string): Uint8Array => new Uint8Array([...BOM, ...bytesOf(text)]);
const LATIN1_SETTINGS: Uint8Array = new Uint8Array([
	...bytesOf('{\n\t"model": "'),
	0xe9,
	...bytesOf('"\n}\n'),
]);
const UTF16_SETTINGS: Uint8Array = new Uint8Array([0xff, 0xfe, 0x7b, 0x00, 0x7d, 0x00]);
const BROKEN: Uint8Array = new Uint8Array([0x23, 0x20, 0xe9, 0x0a]);

async function bytesAt(folder: MemoryProjectFolder, path: string): Promise<number[] | null> {
	const bytes: Uint8Array | null = await folder.readBytes(path, 0);
	return bytes ? [...bytes] : null;
}

interface Observed {
	folder: MemoryProjectFolder;
	installer: MonitoringInstaller;
	calls: string[];
	corrupt: () => void;
}

function observed(
	files: Record<string, string | Uint8Array>,
	corruptAfter: string | null = null,
): Observed {
	const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', files);
	const calls: string[] = [];
	let corrupted: boolean = false;
	const corrupt = (): void => {
		corrupted = true;
	};
	const installer: MonitoringInstaller = createMonitoringInstaller(
		{
			...folder,
			readText: (path: string): Promise<string | null> =>
				corrupted && path === SETTINGS
					? Promise.reject(new InvalidEncodingError(path))
					: folder.readText(path),
			writeText: (path: string, content: string): Promise<void> => {
				calls.push(`write ${path}`);
				if (path === corruptAfter) corrupt();
				return folder.writeText(path, content);
			},
			createDirectory: (path: string): Promise<void> => {
				calls.push(`mkdir ${path}`);
				return folder.createDirectory(path);
			},
			remove: (path: string): Promise<void> => {
				calls.push(`remove ${path}`);
				return folder.remove(path);
			},
		},
		COLLECTOR,
	);
	return { folder, installer, calls, corrupt };
}

describe.each<[string, Uint8Array]>([
	['Latin-1', LATIN1_SETTINGS],
	['UTF-16', UTF16_SETTINGS],
])('MonitoringInstaller with a %s settings.json', (_: string, content: Uint8Array): void => {
	it('should report the encoding problem without writing when describing', async (): Promise<void> => {
		const { folder, installer, calls }: Observed = observed({ [SETTINGS]: content });

		await expect(installer.describe()).resolves.toEqual({
			status: 'problem',
			installedVersion: null,
			appVersion: COLLECTOR_VERSION,
			problems: [{ kind: 'invalid_encoding' }],
		});

		expect(calls).toEqual([]);
		await expect(bytesAt(folder, SETTINGS)).resolves.toEqual([...content]);
	});

	it('should still report the installed version when the collector exists', async (): Promise<void> => {
		const { installer }: Observed = observed({
			[SETTINGS]: content,
			[COLLECTOR_PATH]: collectorOf('0.0.1'),
		});

		await expect(installer.describe()).resolves.toMatchObject({
			status: 'problem',
			installedVersion: '0.0.1',
			problems: [{ kind: 'invalid_encoding' }],
		});
	});

	it('should block the install preview without writing', async (): Promise<void> => {
		const { folder, installer, calls }: Observed = observed({ [SETTINGS]: content });

		await expect(installer.planInstall()).resolves.toEqual({ status: 'invalid_encoding' });

		expect(calls).toEqual([]);
		await expect(folder.list('agent-vision')).resolves.toEqual([]);
	});

	it.each([false, true])(
		'should block the removal preview without deleting when deleteHistory is %s',
		async (deleteHistory: boolean): Promise<void> => {
			const { folder, installer, calls }: Observed = observed({
				[SETTINGS]: content,
				[COLLECTOR_PATH]: COLLECTOR,
				[LOG]: 'x',
			});

			await expect(installer.planRemoval({ deleteHistory })).resolves.toEqual({
				status: 'invalid_encoding',
			});

			expect(calls).toEqual([]);
			await expect(folder.readText(COLLECTOR_PATH)).resolves.toBe(COLLECTOR);
			await expect(folder.readText(LOG)).resolves.toBe('x');
		},
	);
});

describe('MonitoringInstaller when settings.json stops being UTF-8 after the preview', (): void => {
	it.each<[string, Record<string, string>]>([
		['existed', { [SETTINGS]: '{}\n' }],
		['did not exist', {}],
	])(
		'should cancel the installation without any write when the file %s',
		async (_: string, files: Record<string, string>): Promise<void> => {
			const { installer, calls, corrupt }: Observed = observed(files);
			const plan: ChangePlan = planOf(await installer.planInstall());
			corrupt();

			await expect(
				installer.apply(plan, { gitignoreLines: plan.gitignoreLines }),
			).resolves.toEqual({
				status: 'settings_changed',
				result: { status: 'invalid_encoding' },
			});

			expect(calls).toEqual([]);
		},
	);

	it('should cancel the removal without any write', async (): Promise<void> => {
		const installed: Project = project({ [SETTINGS]: '{}\n' });
		await install(installed);
		const { installer, calls, corrupt }: Observed = observed({
			[SETTINGS]: (await installed.folder.readText(SETTINGS))!,
			[COLLECTOR_PATH]: COLLECTOR,
		});
		const plan: ChangePlan = planOf(await installer.planRemoval({ deleteHistory: true }));
		corrupt();

		await expect(installer.apply(plan, { gitignoreLines: [] })).resolves.toEqual({
			status: 'settings_changed',
			result: { status: 'invalid_encoding' },
		});

		expect(calls).toEqual([]);
	});

	it('should not write settings.json when it stops being UTF-8 during the writes', async (): Promise<void> => {
		const { folder, installer, calls }: Observed = observed({ [SETTINGS]: '{}\n' }, GITIGNORE);
		const plan: ChangePlan = planOf(await installer.planInstall());

		await expect(
			installer.apply(plan, { gitignoreLines: plan.gitignoreLines }),
		).resolves.toEqual({
			status: 'settings_changed',
			result: { status: 'invalid_encoding' },
		});

		expect(calls).not.toContain(`write ${SETTINGS}`);
		await expect(folder.readText(SETTINGS)).resolves.toBe('{}\n');
	});
});

describe('MonitoringInstaller with a byte order mark', (): void => {
	it.each([
		['LF', thirdParty],
		['CRLF', windows],
	])(
		'should keep it byte for byte in settings.json and in the backup when the file uses %s',
		async (_: string, text: string): Promise<void> => {
			const original: number[] = [...withBom(text)];
			const target: Observed = observed({ [SETTINGS]: new Uint8Array(original) });
			const plan: ChangePlan = planOf(await target.installer.planInstall());

			await expect(
				target.installer.apply(plan, { gitignoreLines: plan.gitignoreLines }),
			).resolves.toMatchObject({ status: 'applied', state: { status: 'installed' } });

			const after: number[] = (await bytesAt(target.folder, SETTINGS))!;
			expect(after.slice(0, 3)).toEqual(BOM);
			expect(after.slice(3, 6)).not.toEqual(BOM);
			await expect(bytesAt(target.folder, BACKUP)).resolves.toEqual(original);

			const removal: ChangePlan = planOf(
				await target.installer.planRemoval({ deleteHistory: false }),
			);
			await target.installer.apply(removal, { gitignoreLines: [] });

			await expect(bytesAt(target.folder, SETTINGS)).resolves.toEqual(original);
			await expect(bytesAt(target.folder, BACKUP)).resolves.toEqual(after);
		},
	);

	it.each(['', '\n', '  \r\n'])(
		'should treat the file as empty and keep the mark when it is followed only by %j',
		async (rest: string): Promise<void> => {
			const target: Observed = observed({ [SETTINGS]: withBom(rest) });
			await expect(target.installer.describe()).resolves.toMatchObject({
				status: 'not_installed',
				problems: [],
			});
			const plan: ChangePlan = planOf(await target.installer.planInstall());

			await target.installer.apply(plan, { gitignoreLines: [] });

			const after: number[] = (await bytesAt(target.folder, SETTINGS))!;
			expect(after.slice(0, 3)).toEqual(BOM);
			const added: string = new TextDecoder().decode(new Uint8Array(after.slice(3)));
			expect(Object.keys((JSON.parse(added) as Settings).hooks ?? {})).toEqual(HOOKS);
			await expect(bytesAt(target.folder, BACKUP)).resolves.toEqual([...withBom(rest)]);
		},
	);

	it('should not add a mark when the file has none', async (): Promise<void> => {
		const target: Project = project({ [SETTINGS]: '{}\n' });

		await install(target);

		expect((await bytesAt(target.folder, SETTINGS))![0]).toBe('{'.charCodeAt(0));
		expect((await bytesAt(target.folder, BACKUP))![0]).toBe('{'.charCodeAt(0));
	});

	it('should report the line of an invalid JSON when it starts with a mark', async (): Promise<void> => {
		const { installer, calls }: Observed = observed({
			[SETTINGS]: withBom('{\n\t"a": 1,\n}\n'),
		});

		await expect(installer.planInstall()).resolves.toMatchObject({
			status: 'invalid_settings',
			line: 3,
		});
		expect(calls).toEqual([]);
	});
});

describe('MonitoringInstaller with files of its own that are not UTF-8', (): void => {
	it('should install without touching or suggesting lines when .gitignore is one', async (): Promise<void> => {
		const target: Observed = observed({ [GITIGNORE]: BROKEN });
		const plan: ChangePlan = planOf(await target.installer.planInstall());

		expect(plan.gitignoreLines).toEqual([]);
		expect(plan.files.map((file: FileChange) => file.path)).not.toContain(GITIGNORE);
		await expect(
			target.installer.apply(plan, { gitignoreLines: IGNORED }),
		).resolves.toMatchObject({ status: 'applied', state: { status: 'installed' } });

		expect(target.calls).not.toContain(`write ${GITIGNORE}`);
		await expect(bytesAt(target.folder, GITIGNORE)).resolves.toEqual([...BROKEN]);
	});

	it('should leave .gitignore alone when it stops being UTF-8 after the preview', async (): Promise<void> => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', {
			[GITIGNORE]: BROKEN,
		});
		let broken: boolean = false;
		const calls: string[] = [];
		const installer: MonitoringInstaller = createMonitoringInstaller(
			{
				...folder,
				readText: (path: string): Promise<string | null> =>
					path === GITIGNORE && !broken
						? Promise.resolve('meu.txt\n')
						: folder.readText(path),
				writeText: (path: string, content: string): Promise<void> => {
					calls.push(path);
					return folder.writeText(path, content);
				},
			},
			COLLECTOR,
		);
		const plan: ChangePlan = planOf(await installer.planInstall());
		expect(plan.gitignoreLines).toEqual(IGNORED);
		broken = true;

		await expect(
			installer.apply(plan, { gitignoreLines: plan.gitignoreLines }),
		).resolves.toMatchObject({ status: 'applied' });

		expect(calls).not.toContain(GITIGNORE);
		await expect(bytesAt(folder, GITIGNORE)).resolves.toEqual([...BROKEN]);
	});

	it.each(['', 'events/\n'])(
		'should append only the missing lines when .gitignore has a mark followed by %j',
		async (rest: string): Promise<void> => {
			const target: Project = project({ [GITIGNORE]: `\uFEFF${rest}` });

			await install(target);

			await expect(bytesAt(target.folder, GITIGNORE)).resolves.toEqual([
				...withBom(`${IGNORED.join('\n')}\n`),
			]);
		},
	);

	it('should rewrite the collector as present without a version when it is not UTF-8', async (): Promise<void> => {
		const installed: Project = project();
		await install(installed);
		const settings: string = (await installed.folder.readText(SETTINGS))!;
		const target: Observed = observed({ [SETTINGS]: settings, [COLLECTOR_PATH]: BROKEN });

		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'problem',
			installedVersion: null,
			problems: [{ kind: 'unknown_collector' }],
		});
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		expect(plan.files).toContainEqual({ path: COLLECTOR_PATH, action: 'update' });
		await expect(target.installer.apply(plan, { gitignoreLines: [] })).resolves.toMatchObject({
			status: 'applied',
			state: { status: 'installed' },
		});

		await expect(target.folder.readText(COLLECTOR_PATH)).resolves.toBe(COLLECTOR);
	});

	it('should delete the collector when removing and it is not UTF-8', async (): Promise<void> => {
		const target: Observed = observed({ [COLLECTOR_PATH]: BROKEN });
		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'not_installed',
		});
		const plan: ChangePlan = planOf(
			await target.installer.planRemoval({ deleteHistory: false }),
		);

		await target.installer.apply(plan, { gitignoreLines: [] });

		await expect(bytesAt(target.folder, COLLECTOR_PATH)).resolves.toBeNull();
	});
});

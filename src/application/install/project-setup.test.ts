import { describe, expect, it } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../../adapters/fs-memory/memory-project-folder';
import type { FolderGrant } from '../../ports/folder-picker';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';
import { pickProjectRoot } from './project-setup';
import type {
	ApplyResult,
	PickRootResult,
	PreviewFile,
	ProjectSetup,
	ProjectSetupDependencies,
	SetupPlanResult,
	SetupPreview,
	SetupProject,
	SetupRegistration,
} from './setup-types';

type Operation = 'write' | 'remove';

type Intercept = (operation: Operation, path: string) => Promise<string | void>;

interface World {
	disk: MemoryProjectFolder;
	mutations: string[];
	intercept: Intercept;
	saved: SetupProject | null;
	registrations: SetupRegistration[];
	forgotten: { historyKept: boolean }[];
	dependencies: ProjectSetupDependencies;
}

const COLLECTOR: string = 'collector body\n';
const SETTINGS: string = '.claude/settings.local.json';
const GITIGNORE: string = 'agent-vision/.gitignore';
const SCRIPT: string = 'agent-vision/collector.mjs';
const BACKUP: string = 'agent-vision/settings.local.json.bak';
const LOG: string = 'agent-vision/collector-errors.log';
const ARGUMENT: string = '${CLAUDE_PROJECT_DIR}/agent-vision/collector.mjs';
const RULE: string = 'Edit(/agent-vision/**)';
const EVENTS: [string, string | undefined][] = [
	['SessionStart', undefined],
	['UserPromptSubmit', undefined],
	['SubagentStart', undefined],
	['SubagentStop', undefined],
	['Stop', undefined],
	['SessionEnd', undefined],
	['PreToolUse', 'Agent|AskUserQuestion'],
	['PostToolUse', 'Agent'],
	['PermissionRequest', undefined],
	['PostToolBatch', undefined],
	['Interrupt', undefined],
	['StopFailure', undefined],
];
const OWN_PATHS: string[] = [SETTINGS, GITIGNORE, SCRIPT, BACKUP];

const THIRD_PARTY: string = `${JSON.stringify(
	{
		env: { TOKEN: 'SEGREDO-env' },
		permissions: { allow: ['Bash(ls)'], deny: ['Read(./SEGREDO)'] },
		hooks: {
			Stop: [{ hooks: [{ type: 'command', command: 'SEGREDO-hook' }] }],
			Notification: [{ hooks: [{ type: 'command', command: 'SEGREDO-notify' }] }],
		},
	},
	null,
	2,
)}\n`;

function handler(name: string, timeout: number = 5): Record<string, unknown> {
	return { type: 'command', command: 'node', args: [ARGUMENT, name], timeout };
}

function group(name: string, matcher: string | undefined): Record<string, unknown> {
	return { ...(matcher === undefined ? {} : { matcher }), hooks: [handler(name)] };
}

function ownHooks(): Record<string, unknown[]> {
	return Object.fromEntries(
		EVENTS.map(([name, matcher]: [string, string | undefined]) => [
			name,
			[group(name, matcher)],
		]),
	);
}

function grantFor(disk: ProjectFolder, path: string = ''): FolderGrant {
	return {
		name: path === '' ? 'demo' : path,
		handle: `demo/${path}`,
		isSameFolder: (other: FolderGrant) => Promise.resolve(other.handle === `demo/${path}`),
		hasAccess: () => Promise.resolve(true),
		requestAccess: () => Promise.resolve(true),
		child: async (name: string): Promise<FolderGrant | null> => {
			const child: string = path === '' ? name : `${path}/${name}`;
			return (await disk.entryKind(child)) === 'directory' ? grantFor(disk, child) : null;
		},
		isAvailable: () => Promise.resolve(true),
		open: () => disk,
	};
}

function createWorld(initial: Record<string, string | Uint8Array> = {}): World {
	const disk: MemoryProjectFolder = createMemoryProjectFolder('demo', initial);

	async function mutate(operation: Operation, path: string): Promise<string | void> {
		world.mutations.push(`${operation} ${path}`);
		return world.intercept(operation, path);
	}

	const recorded: ProjectFolder = {
		...disk,
		writeText: async (path: string, content: string) => {
			const replaced: string | void = await mutate('write', path);
			await disk.writeText(path, replaced ?? content);
		},
		replaceText: async (path: string, expected: string | null, content: string) => {
			const replaced: string | void = await mutate('write', path);
			return disk.replaceText(path, expected, replaced ?? content);
		},
		remove: async (path: string) => {
			await mutate('remove', path);
			await disk.remove(path);
		},
	};

	const world: World = {
		disk,
		mutations: [],
		intercept: () => Promise.resolve(),
		saved: null,
		registrations: [],
		forgotten: [],
		dependencies: {
			picker: {
				pick: () => Promise.resolve(grantFor(recorded)),
				restore: () => null,
			},
			collector: COLLECTOR,
			isAppStale: () => Promise.resolve(false),
			isReplaceable: () => Promise.resolve(false),
			findProject: async (folder: FolderGrant) =>
				world.saved?.folder && (await folder.isSameFolder(world.saved.folder))
					? world.saved
					: null,
			saveProject: (registration: SetupRegistration) => {
				world.registrations.push(registration);
				const { project, name, folder }: SetupRegistration = registration;
				world.saved = {
					id: project?.id ?? `p${world.registrations.length}`,
					name,
					folder,
				};
				return Promise.resolve();
			},
			forgetProject: (_: SetupProject, removal: { historyKept: boolean }) => {
				world.forgotten.push(removal);
				return Promise.resolve();
			},
		},
	};
	return world;
}

async function select(world: World): Promise<ProjectSetup> {
	const result: PickRootResult = await pickProjectRoot(world.dependencies, world.saved);
	if (result.status !== 'selected') throw new Error(`pasta recusada: ${result.status}`);
	return result.setup;
}

function previewOf(result: SetupPlanResult): SetupPreview {
	if (result.status !== 'ready') throw new Error(`prévia recusada: ${result.status}`);
	return result.preview;
}

async function install(world: World): Promise<void> {
	const setup: ProjectSetup = await select(world);
	previewOf(await setup.planInstall());
	await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });
	world.mutations = [];
}

async function installed(initial: Record<string, string | Uint8Array> = {}): Promise<World> {
	const world: World = createWorld(initial);
	await install(world);
	return world;
}

async function remove(world: World, deleteHistory: boolean): Promise<ApplyResult> {
	const setup: ProjectSetup = await select(world);
	previewOf(await setup.planRemoval({ deleteHistory }));
	return setup.apply('demo');
}

async function filesOf(disk: ProjectFolder, path: string = ''): Promise<Record<string, string>> {
	const found: Record<string, string> = {};
	const entries: DirectoryEntry[] = await disk.list(path);
	for (const { name, kind } of entries) {
		const child: string = path === '' ? name : `${path}/${name}`;
		if (kind === 'directory') Object.assign(found, await filesOf(disk, child));
		else {
			const bytes: Uint8Array = (await disk.readBytes(child, 0))!;
			found[child] = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
		}
	}
	return found;
}

async function bytesOf(disk: ProjectFolder, path: string): Promise<number[]> {
	return [...(await disk.readBytes(path, 0))!];
}

async function settingsOf(world: World): Promise<Record<string, unknown>> {
	return JSON.parse((await world.disk.readText(SETTINGS))!) as Record<string, unknown>;
}

function parsed(lines: string[]): unknown {
	return JSON.parse(lines.join('\n'));
}

function failOn(operation: Operation, path: string): Intercept {
	return (current: Operation, target: string): Promise<void> =>
		current === operation && target === path
			? Promise.reject(new Error('falha injetada'))
			: Promise.resolve();
}

function putOn(world: World, path: string, extra: string, content: string): Intercept {
	return async (_: Operation, target: string): Promise<void> => {
		if (target === path) await world.disk.writeText(extra, content);
	};
}

describe('configuring a project shows a preview before writing', () => {
	it('should list the folder, the files and only its own lines when the root is not configured', async () => {
		const world: World = createWorld({ [SETTINGS]: THIRD_PARTY });

		const setup: ProjectSetup = await select(world);
		const preview: SetupPreview = previewOf(await setup.planInstall());

		expect(setup.folderName).toBe('demo');
		expect(preview.kind).toBe('install');
		expect(preview.files).toEqual<PreviewFile[]>([
			{ path: GITIGNORE, action: 'create' },
			{ path: SCRIPT, action: 'create' },
			{ path: SETTINGS, action: 'update' },
		]);
		expect(parsed(preview.addedLines)).toEqual({
			hooks: ownHooks(),
			permissions: { deny: [RULE] },
		});
		expect(preview.removedLines).toEqual([]);
		expect(preview.addedLines.join('\n')).not.toContain('SEGREDO');
		expect(world.mutations).toEqual([]);
	});
});

describe('configuring a project keeps what the user already had', () => {
	it('should add only its hooks and the protection rule when settings have third-party content', async () => {
		const world: World = createWorld({
			[SETTINGS]: THIRD_PARTY,
			'.claude/settings.json': '{"a":1}',
			'src/app.ts': 'x',
		});
		const before: Record<string, string> = await filesOf(world.disk);

		await install(world);

		const settings: Record<string, unknown> = await settingsOf(world);
		const hooks: Record<string, unknown[]> = settings['hooks'] as Record<string, unknown[]>;
		expect(settings['env']).toEqual({ TOKEN: 'SEGREDO-env' });
		expect(settings['permissions']).toEqual({
			allow: ['Bash(ls)'],
			deny: [RULE, 'Read(./SEGREDO)'],
		});
		expect(Object.keys(hooks).sort()).toEqual(
			[...EVENTS.map(([name]: [string, string | undefined]) => name), 'Notification'].sort(),
		);
		expect(hooks['Stop']).toEqual([
			group('Stop', undefined),
			{ hooks: [{ type: 'command', command: 'SEGREDO-hook' }] },
		]);
		expect(hooks['Notification']).toEqual([
			{ hooks: [{ type: 'command', command: 'SEGREDO-notify' }] },
		]);
		const after: Record<string, string> = await filesOf(world.disk);
		expect(after).toEqual({
			...before,
			[SETTINGS]: after[SETTINGS],
			[GITIGNORE]: '*\n',
			[SCRIPT]: COLLECTOR,
		});
	});

	it('should keep an identical copy while writing settings and delete it after checking', async () => {
		const world: World = createWorld({ [SETTINGS]: THIRD_PARTY });
		let copy: string | null = null;
		world.intercept = async (operation: Operation, path: string): Promise<void> => {
			if (operation === 'write' && path === SETTINGS) {
				copy = await world.disk.readText(BACKUP);
			}
		};

		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());
		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

		expect(copy).toBe(THIRD_PARTY);
		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
		expect(world.mutations).toEqual([
			`write ${GITIGNORE}`,
			`write ${SCRIPT}`,
			`write ${BACKUP}`,
			`write ${SETTINGS}`,
			`remove ${BACKUP}`,
		]);
	});

	it.each<[string, Record<string, string>]>([
		['there is no .claude folder', {}],
		['only the shared settings file exists', { '.claude/settings.json': '{"a":1}' }],
	])(
		'should create the local settings without a copy when %s',
		async (_name: string, initial: Record<string, string>) => {
			const world: World = createWorld(initial);
			const setup: ProjectSetup = await select(world);
			const preview: SetupPreview = previewOf(await setup.planInstall());

			await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

			expect(preview.files).toContainEqual({ path: SETTINGS, action: 'create' });
			expect(await settingsOf(world)).toEqual({
				hooks: ownHooks(),
				permissions: { deny: [RULE] },
			});
			expect(world.mutations.filter((item: string) => item.endsWith(BACKUP))).toEqual([]);
			await expect(world.disk.readText('.claude/settings.json')).resolves.toBe(
				initial['.claude/settings.json'] ?? null,
			);
		},
	);

	it('should write an ignore file that hides the whole data folder when configuring', async () => {
		const world: World = await installed();

		await expect(world.disk.readText(GITIGNORE)).resolves.toBe('*\n');
	});
});

describe('configuring is refused when the data folder has foreign content', () => {
	it.each<[string, string, string]>([
		['an unknown file', 'agent-vision/notes.txt', 'notes.txt'],
		['events as a file', 'agent-vision/events', 'events'],
		['the collector as a folder', `${SCRIPT}/a.js`, 'collector.mjs'],
		['another case for the collector', 'agent-vision/Collector.mjs', 'Collector.mjs'],
		['another case for the folder', 'Agent-Vision/.gitignore', 'Agent-Vision'],
		['a file in place of the folder', 'agent-vision', 'agent-vision'],
	])(
		'should name the item and change nothing when there is %s',
		async (_name: string, path: string, item: string) => {
			const world: World = createWorld({ [path]: 'x' });

			await expect(pickProjectRoot(world.dependencies)).resolves.toEqual({
				status: 'foreign_content',
				names: [item],
			});
			expect(world.mutations).toEqual([]);
		},
	);

	it('should refuse the preview when the foreign item appears after the folder was chosen', async () => {
		const world: World = createWorld();
		const setup: ProjectSetup = await select(world);
		await world.disk.writeText('agent-vision/notes.txt', 'x');

		await expect(setup.planInstall()).resolves.toEqual({
			status: 'foreign_content',
			names: ['notes.txt'],
		});
		expect(world.mutations).toEqual([]);
	});
});

async function changeGrant(world: World, changes: Partial<FolderGrant>): Promise<void> {
	const grant: FolderGrant = (await world.dependencies.picker.pick())!;
	world.dependencies.picker.pick = () => Promise.resolve({ ...grant, ...changes });
}

async function expectUntouched(world: World, before: Record<string, string>): Promise<void> {
	expect(world.mutations).toEqual([]);
	expect(await filesOf(world.disk)).toEqual(before);
}

describe('the chosen folder is refused without writing or deleting', () => {
	it.each<[string, string]>([
		['the root holds credentials', '.credentials.json'],
		['the root holds the session history', 'history.jsonl'],
		['its .claude folder holds the projects', '.claude/projects/a.jsonl'],
		['its .claude folder holds credentials', '.claude/.credentials.json'],
		['its .claude folder holds the session history', '.claude/history.jsonl'],
	])('should report the global folder when %s', async (_name: string, path: string) => {
		const world: World = createWorld({ [path]: 'x' });
		const before: Record<string, string> = await filesOf(world.disk);

		await expect(pickProjectRoot(world.dependencies)).resolves.toEqual({
			status: 'global_folder',
		});
		await expectUntouched(world, before);
	});

	it.each<[string, string, Record<string, string>]>([
		['claude_folder', '.claude', { 'settings.local.json': '{}' }],
		['own_folder', 'agent-vision', { 'collector.mjs': COLLECTOR }],
	])(
		'should report %s when the chosen folder is named %s',
		async (status: string, name: string, files: Record<string, string>) => {
			const world: World = createWorld(files);
			const before: Record<string, string> = await filesOf(world.disk);
			await changeGrant(world, { name });

			await expect(pickProjectRoot(world.dependencies)).resolves.toEqual({ status });
			await expectUntouched(world, before);
		},
	);

	it('should name the other project when the folder belongs to it', async () => {
		const world: World = await installed();
		const before: Record<string, string> = await filesOf(world.disk);
		const target: SetupProject = { id: 'p2', name: 'outro', folder: null };

		await expect(pickProjectRoot(world.dependencies, target)).resolves.toEqual({
			status: 'other_project',
			name: 'demo',
		});
		await expectUntouched(world, before);
	});

	it('should report another folder when it is not the folder of the project', async () => {
		const world: World = createWorld({ [SETTINGS]: '{}' });
		const before: Record<string, string> = await filesOf(world.disk);
		const target: SetupProject = {
			id: 'p2',
			name: 'outro',
			folder: grantFor(world.disk, 'outra'),
		};

		await expect(pickProjectRoot(world.dependencies, target)).resolves.toEqual({
			status: 'other_folder',
		});
		await expectUntouched(world, before);
	});

	it('should refuse the removal preview when the folder is not a configured project', async () => {
		const world: World = createWorld({ [SCRIPT]: COLLECTOR });
		const before: Record<string, string> = await filesOf(world.disk);
		const setup: ProjectSetup = await select(world);

		await expect(setup.planRemoval({ deleteHistory: true })).resolves.toEqual({
			status: 'other_folder',
		});
		await expectUntouched(world, before);
	});

	it('should delete nothing when the folder stops being the project one after the preview', async () => {
		const world: World = await installed();
		const before: Record<string, string> = await filesOf(world.disk);
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: true }));
		world.saved!.folder = grantFor(world.disk, 'outra');

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'other_folder' });
		await expectUntouched(world, before);
		expect(world.forgotten).toEqual([]);
	});
});

describe('nothing is written while the application cannot write', () => {
	it('should write nothing when write access is denied while configuring', async () => {
		const world: World = createWorld({ [SETTINGS]: '{}' });
		const before: Record<string, string> = await filesOf(world.disk);
		await changeGrant(world, { requestAccess: () => Promise.resolve(false) });
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'access_denied' });
		await expectUntouched(world, before);
		expect(world.registrations).toEqual([]);
	});

	it('should delete nothing when write access is denied while removing', async () => {
		const world: World = await installed();
		const before: Record<string, string> = await filesOf(world.disk);
		await changeGrant(world, { requestAccess: () => Promise.resolve(false) });

		await expect(remove(world, true)).resolves.toEqual({ status: 'access_denied' });
		await expectUntouched(world, before);
		expect(world.forgotten).toEqual([]);
	});

	it('should write nothing when the application is older than the project setup', async () => {
		const world: World = createWorld({ [SETTINGS]: '{}' });
		const before: Record<string, string> = await filesOf(world.disk);
		world.dependencies.isAppStale = () => Promise.resolve(true);
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'stale_app' });
		await expectUntouched(world, before);
		expect(world.registrations).toEqual([]);
	});
});

describe('hooks and collector never get out of step', () => {
	it('should register no hook when the collector changes after being written', async () => {
		const world: World = createWorld({ [SETTINGS]: '{}' });
		world.intercept = putOn(world, BACKUP, SCRIPT, 'alterado');
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());

		await expect(setup.apply('demo')).resolves.toEqual({
			status: 'verification_failed',
			path: SCRIPT,
			backupKept: false,
		});
		await expect(world.disk.readText(SETTINGS)).resolves.toBe('{}');
		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
		expect(world.mutations).not.toContain(`write ${SETTINGS}`);
	});

	it('should keep the collector when the final check of the removal fails', async () => {
		const world: World = await installed();
		const configured: string = (await world.disk.readText(SETTINGS))!;
		world.intercept = (operation: Operation, path: string) =>
			Promise.resolve(operation === 'write' && path === SETTINGS ? configured : undefined);

		await expect(remove(world, true)).resolves.toEqual({
			status: 'verification_failed',
			path: SETTINGS,
			backupKept: true,
		});
		await expect(world.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
		expect(world.mutations).not.toContain(`remove ${SCRIPT}`);
		expect(world.forgotten).toEqual([]);
	});
});

describe('configuring again an already configured project', () => {
	it('should change nothing and keep the history when everything is in place', async () => {
		const world: World = await installed({ [SETTINGS]: THIRD_PARTY });
		await world.disk.writeText('agent-vision/events/s1.jsonl', '{}\n');
		const before: Record<string, string> = await filesOf(world.disk);

		const saved: SetupProject = world.saved!;
		const result: PickRootResult = await pickProjectRoot(world.dependencies);
		if (result.status !== 'selected') throw new Error(`pasta recusada: ${result.status}`);
		const setup: ProjectSetup = result.setup;
		const preview: SetupPreview = previewOf(await setup.planInstall());

		expect(setup.project).toEqual(saved);
		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

		expect(world.registrations.at(-1)?.project?.id).toBe('p1');
		expect(world.saved?.id).toBe('p1');
		expect(preview).toEqual<SetupPreview>({
			kind: 'nothing_to_do',
			addedLines: [],
			removedLines: [],
			files: [],
		});
		expect(world.mutations).toEqual([]);
		expect(await filesOf(world.disk)).toEqual(before);
		const text: string = before[SETTINGS]!;
		expect(text.split(RULE)).toHaveLength(2);
		expect(text.split(ARGUMENT)).toHaveLength(EVENTS.length + 1);
	});
});

describe('configuring completes only what is missing', () => {
	const partial: string = JSON.stringify({ hooks: { Stop: [group('Stop', undefined)] } });

	it('should add only the absent hooks when some are already registered', async () => {
		const world: World = createWorld({ [SETTINGS]: partial });
		const setup: ProjectSetup = await select(world);
		const preview: SetupPreview = previewOf(await setup.planInstall());

		await setup.apply('demo');

		const added: { hooks: Record<string, unknown> } = parsed(preview.addedLines) as {
			hooks: Record<string, unknown>;
		};
		expect(Object.keys(added.hooks)).toHaveLength(EVENTS.length - 1);
		expect(added.hooks).not.toHaveProperty('Stop');
		expect((await settingsOf(world))['hooks']).toEqual(ownHooks());
	});

	it('should keep the copy and report the path when the final check fails', async () => {
		const world: World = createWorld({ [SETTINGS]: partial });
		world.intercept = (_: Operation, path: string) =>
			Promise.resolve(path === SETTINGS ? '{}' : undefined);
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());

		await expect(setup.apply('demo')).resolves.toEqual({
			status: 'verification_failed',
			path: SETTINGS,
			backupKept: true,
		});
		await expect(world.disk.readText(BACKUP)).resolves.toBe(partial);
		expect(world.saved).toBeNull();
	});

	it('should refuse to overwrite a different copy when one is already there', async () => {
		const world: World = createWorld({ [SETTINGS]: partial, [BACKUP]: 'antiga' });
		const setup: ProjectSetup = await select(world);

		await expect(setup.planInstall()).resolves.toEqual({
			status: 'backup_exists',
			path: BACKUP,
		});
		await expect(world.disk.readText(BACKUP)).resolves.toBe('antiga');
		expect(world.mutations).toEqual([]);
	});
});

describe('invalid local settings block the change with a reason', () => {
	it.each<[string, string | Uint8Array, object]>([
		[
			'the JSON is broken',
			'{\n  "a": 1,\n  oops\n}',
			{ status: 'invalid_settings', line: 3, message: 'JSON inválido' },
		],
		[
			'hooks is not an object',
			'{"hooks": []}',
			{ status: 'invalid_settings', line: 1, message: 'Formato inesperado em "hooks"' },
		],
		[
			'a managed event is not a list',
			'{"hooks": {"Stop": {}}}',
			{ status: 'invalid_settings', line: 1, message: 'Formato inesperado em "hooks.Stop"' },
		],
		[
			'the root is a list',
			'[]',
			{
				status: 'invalid_settings',
				line: 1,
				message: 'Formato inesperado em settings.local.json',
			},
		],
		[
			'the file is not UTF-8',
			new Uint8Array([0x7b, 0xe9, 0x7d]),
			{ status: 'invalid_encoding' },
		],
	])(
		'should write nothing, not even the data folder, when %s',
		async (_name: string, content: string | Uint8Array, expected: object) => {
			const world: World = createWorld({ [SETTINGS]: content });
			const setup: ProjectSetup = await select(world);

			await expect(setup.planInstall()).resolves.toEqual(expected);
			expect(world.mutations).toEqual([]);
			await expect(world.disk.exists('agent-vision')).resolves.toBe(false);
		},
	);
});

describe('settings changed while the preview is open are not overwritten', () => {
	it.each<[string, Record<string, string>]>([
		['the file changes', { [SETTINGS]: '{}' }],
		['the file starts to exist', {}],
	])(
		'should keep the newer content when %s',
		async (_name: string, initial: Record<string, string>) => {
			const world: World = createWorld(initial);
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planInstall());
			await world.disk.writeText(SETTINGS, '{"novo":true}');

			await expect(setup.apply('demo')).resolves.toEqual({ status: 'settings_changed' });
			await expect(world.disk.readText(SETTINGS)).resolves.toBe('{"novo":true}');
			expect(world.mutations).toEqual([]);
		},
	);

	it('should keep the newer content and drop its copy when the file changes during the write', async () => {
		const world: World = createWorld({ [SETTINGS]: '{}' });
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());
		world.intercept = putOn(world, BACKUP, SETTINGS, '{"novo":true}');

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'settings_changed' });
		await expect(world.disk.readText(SETTINGS)).resolves.toBe('{"novo":true}');
		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
	});
});

describe('a failed write leaves an incomplete configuration without a broken hook', () => {
	it.each<[Operation, string, boolean]>([
		['write', GITIGNORE, false],
		['write', SCRIPT, false],
		['write', BACKUP, false],
		['write', SETTINGS, false],
		['remove', BACKUP, true],
	])(
		'should report incomplete when the %s of %s fails',
		async (operation: Operation, path: string, backupKept: boolean) => {
			const world: World = createWorld({ [SETTINGS]: '{}' });
			world.intercept = failOn(operation, path);
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planInstall());

			await expect(setup.apply('demo')).resolves.toEqual({
				status: 'incomplete',
				path,
				backupKept,
			});

			const settings: string = (await world.disk.readText(SETTINGS))!;
			if (settings.includes(ARGUMENT)) {
				await expect(world.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
			} else {
				expect(settings).toBe('{}');
			}
			expect(world.saved).toBeNull();
		},
	);

	it.each<[string, Record<string, string>]>([
		['absent', {}],
		['different', { [SCRIPT]: 'versão antiga' }],
	])(
		'should not register any hook when the collector stays %s after being written',
		async (_name: string, initial: Record<string, string>) => {
			const world: World = createWorld({ [SETTINGS]: '{}', ...initial });
			world.intercept = (_: Operation, path: string) =>
				Promise.resolve(path === SCRIPT ? 'truncado' : undefined);
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planInstall());

			await expect(setup.apply('demo')).resolves.toEqual({
				status: 'verification_failed',
				path: SCRIPT,
				backupKept: false,
			});
			await expect(world.disk.readText(SETTINGS)).resolves.toBe('{}');
			expect(world.mutations).not.toContain(`write ${SETTINGS}`);
		},
	);
});

describe('a safety copy that does not match stops the change', () => {
	const truncateBackup: Intercept = (_: Operation, path: string) =>
		Promise.resolve(path === BACKUP ? 'truncado' : undefined);
	const failure: ApplyResult = {
		status: 'verification_failed',
		path: BACKUP,
		backupKept: false,
	};

	it('should keep the settings and discard the copy when configuring', async () => {
		const world: World = createWorld({ [SETTINGS]: THIRD_PARTY });
		world.intercept = truncateBackup;
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planInstall());

		await expect(setup.apply('demo')).resolves.toEqual(failure);

		await expect(world.disk.readText(SETTINGS)).resolves.toBe(THIRD_PARTY);
		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
		expect(world.mutations).not.toContain(`write ${SETTINGS}`);
		expect(world.saved).toBeNull();
	});

	it('should keep the settings and the installation when removing', async () => {
		const world: World = await installed();
		const configured: string = (await world.disk.readText(SETTINGS))!;
		world.intercept = truncateBackup;

		await expect(remove(world, true)).resolves.toEqual(failure);

		await expect(world.disk.readText(SETTINGS)).resolves.toBe(configured);
		await expect(world.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
		expect(world.mutations).not.toContain(`write ${SETTINGS}`);
		expect(world.forgotten).toEqual([]);
	});
});

describe('removing the setup while keeping the history', () => {
	it('should remove hooks, rule and collector and keep the events when history is kept', async () => {
		const world: World = await installed({ [SETTINGS]: THIRD_PARTY });
		await world.disk.writeText('agent-vision/events/s1.jsonl', '{}\n');
		await world.disk.writeText(LOG, 'log\n');

		await expect(remove(world, false)).resolves.toEqual({ status: 'applied' });

		await expect(world.disk.readText(SETTINGS)).resolves.toBe(THIRD_PARTY);
		expect(await filesOf(world.disk)).toEqual({
			[SETTINGS]: THIRD_PARTY,
			[GITIGNORE]: '*\n',
			[LOG]: 'log\n',
			'agent-vision/events/s1.jsonl': '{}\n',
		});
		expect(world.forgotten).toEqual([{ historyKept: true }]);
		expect(world.mutations).toEqual([
			`write ${BACKUP}`,
			`write ${SETTINGS}`,
			`remove ${BACKUP}`,
			`remove ${SCRIPT}`,
		]);
	});
});

describe('removing the setup and erasing the history', () => {
	async function withHistory(): Promise<World> {
		const world: World = createWorld();
		await world.disk.createDirectory('agent-vision/events');
		await install(world);
		await world.disk.writeText('agent-vision/events/s1.jsonl', '{}\n');
		await world.disk.writeText('agent-vision/events/s2.jsonl', '{}\n');
		await world.disk.writeText(LOG, 'log\n');
		return world;
	}

	it('should remove everything, folders included, when nothing foreign is there', async () => {
		const world: World = await withHistory();
		const setup: ProjectSetup = await select(world);
		const preview: SetupPreview = previewOf(await setup.planRemoval({ deleteHistory: true }));

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

		expect(preview.files.map(({ path }: PreviewFile) => path)).toEqual([
			SETTINGS,
			SCRIPT,
			'agent-vision/events',
			LOG,
			GITIGNORE,
			'agent-vision',
		]);
		expect(Object.keys(await filesOf(world.disk))).toEqual([SETTINGS]);
		expect(world.mutations).toContain('remove agent-vision/events');
		expect(world.mutations).toContain('remove agent-vision');
		expect(world.forgotten).toEqual([{ historyKept: false }]);
	});

	it.each<[string, string]>([
		['the data folder', 'agent-vision/notes.txt'],
		['the events folder', 'agent-vision/events/notes.txt'],
		['a session-like name with another extension', 'agent-vision/events/s1.json'],
	])(
		'should keep the foreign file, its folder and the ignore file when it is in %s',
		async (_name: string, foreign: string) => {
			const world: World = await withHistory();
			await world.disk.writeText(foreign, 'meu');
			const setup: ProjectSetup = await select(world);
			const preview: SetupPreview = previewOf(
				await setup.planRemoval({ deleteHistory: true }),
			);

			await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

			const listed: string[] = preview.files.map(({ path }: PreviewFile) => path);
			expect(listed).not.toContain(GITIGNORE);
			expect(listed).not.toContain('agent-vision');
			expect(Object.keys(await filesOf(world.disk)).sort()).toEqual(
				[SETTINGS, GITIGNORE, foreign].sort(),
			);
			expect(world.mutations).not.toContain('remove agent-vision');
			expect(world.forgotten).toEqual([{ historyKept: false }]);
		},
	);

	it.each<[string]>([['agent-vision/notes.txt'], ['agent-vision/events/notes.txt']])(
		'should keep the ignore file when %s appears after the preview',
		async (foreign: string) => {
			const world: World = await withHistory();
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planRemoval({ deleteHistory: true }));
			await world.disk.writeText(foreign, 'meu');

			await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

			expect(Object.keys(await filesOf(world.disk)).sort()).toEqual(
				[SETTINGS, GITIGNORE, foreign].sort(),
			);
		},
	);
});

describe('removal with invalid or changed settings deletes nothing', () => {
	it.each<[string, string | Uint8Array, string]>([
		['the JSON is broken', '{', 'invalid_settings'],
		['the root is a list', '[]', 'invalid_settings'],
		['the file is not UTF-8', new Uint8Array([0xff]), 'invalid_encoding'],
	])(
		'should refuse the preview when %s',
		async (_name: string, content: string | Uint8Array, status: string) => {
			const world: World = createWorld({ [SETTINGS]: content, [SCRIPT]: COLLECTOR });
			world.saved = { id: 'p1', name: 'demo', folder: grantFor(world.disk, 'agent-vision') };
			const setup: ProjectSetup = await select(world);

			await expect(setup.planRemoval({ deleteHistory: true })).resolves.toMatchObject({
				status,
			});
			await expect(world.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
			expect(world.mutations).toEqual([]);
		},
	);

	it.each<[string, string]>([
		['{"novo":true}', 'settings_changed'],
		['{', 'invalid_settings'],
	])(
		'should delete nothing when the file becomes %s after the preview',
		async (content: string, status: string) => {
			const world: World = await installed();
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planRemoval({ deleteHistory: true }));
			await world.disk.writeText(SETTINGS, content);

			await expect(setup.apply('demo')).resolves.toMatchObject({ status });
			await expect(world.disk.readText(SETTINGS)).resolves.toBe(content);
			expect(world.mutations).toEqual([]);
			expect(world.forgotten).toEqual([]);
		},
	);
});

describe('removal never destroys a copy that differs from the current settings', () => {
	it.each<[string, string | null]>([
		['present', '{"a":1}'],
		['empty', ''],
		['absent', null],
	])(
		'should refuse and keep the copy when the settings are %s',
		async (_name: string, settings: string | null) => {
			const world: World = await installed();
			await world.disk.remove(SETTINGS);
			if (settings !== null) await world.disk.writeText(SETTINGS, settings);
			await world.disk.writeText(BACKUP, 'original');
			const setup: ProjectSetup = await select(world);

			await expect(setup.planRemoval({ deleteHistory: false })).resolves.toEqual({
				status: 'backup_exists',
				path: BACKUP,
			});
			await expect(world.disk.readText(BACKUP)).resolves.toBe('original');
			expect(world.mutations).toEqual([]);
		},
	);

	it('should reuse and then delete the copy when it equals the current settings', async () => {
		const world: World = await installed();
		await world.disk.writeText(BACKUP, (await world.disk.readText(SETTINGS))!);

		await expect(remove(world, false)).resolves.toEqual({ status: 'applied' });

		await expect(world.disk.exists(BACKUP)).resolves.toBe(false);
		expect(world.mutations).not.toContain(`write ${BACKUP}`);
		expect(await settingsOf(world)).toEqual({});
	});

	it('should refuse and keep the copy when it appears after the preview', async () => {
		const world: World = await installed();
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: false }));
		await world.disk.writeText(BACKUP, 'original');

		await expect(setup.apply('demo')).resolves.toEqual({
			status: 'backup_exists',
			path: BACKUP,
		});
		await expect(world.disk.readText(BACKUP)).resolves.toBe('original');
		expect(world.mutations).toEqual([]);
	});

	it('should not overwrite the copy when it appears while the removal is running', async () => {
		const world: World = await installed();
		await world.disk.remove(GITIGNORE);
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: false }));
		world.intercept = putOn(world, GITIGNORE, BACKUP, 'original');

		await expect(setup.apply('demo')).resolves.toEqual({
			status: 'backup_exists',
			path: BACKUP,
		});
		await expect(world.disk.readText(BACKUP)).resolves.toBe('original');
		await expect(world.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
	});
});

describe('removed lines show the hooks exactly as they are in the file', () => {
	const stale: Record<string, unknown> = handler('PreToolUse', 30);
	const foreign: Record<string, unknown> = { type: 'command', command: 'SEGREDO-hook' };
	const content: string = JSON.stringify({
		hooks: { PreToolUse: [{ matcher: 'Agent', hooks: [stale, foreign] }] },
	});
	const expected: object = { hooks: { PreToolUse: [{ matcher: 'Agent', hooks: [stale] }] } };

	it('should show the old matcher and timeout when the setup is updated', async () => {
		const world: World = createWorld({ [SETTINGS]: content });
		const setup: ProjectSetup = await select(world);
		const preview: SetupPreview = previewOf(await setup.planInstall());

		await setup.apply('demo');

		expect(parsed(preview.removedLines)).toEqual(expected);
		const hooks: Record<string, unknown[]> = (await settingsOf(world))['hooks'] as Record<
			string,
			unknown[]
		>;
		expect(hooks['PreToolUse']).toContainEqual({ matcher: 'Agent', hooks: [foreign] });
		expect(JSON.stringify(hooks['PreToolUse'])).not.toContain('"timeout":30');
	});

	it('should show the old matcher and timeout when the setup is removed', async () => {
		const world: World = await installed();
		await world.disk.writeText(SETTINGS, content);
		const setup: ProjectSetup = await select(world);

		const preview: SetupPreview = previewOf(await setup.planRemoval({ deleteHistory: false }));

		expect(parsed(preview.removedLines)).toEqual(expected);
		expect(preview.removedLines.join('\n')).not.toContain('SEGREDO');
	});
});

describe('removal is refused when a foreign item differs only in letter case', () => {
	it.each<[string, string]>([
		['Collector.mjs', 'agent-vision/Collector.mjs'],
		['Collector-Errors.log', 'agent-vision/Collector-Errors.log'],
		['Events', 'agent-vision/Events/s1.jsonl'],
	])('should block the preview when there is %s', async (item: string, path: string) => {
		const world: World = await installed();
		await world.disk.writeText(path, 'meu');
		const setup: ProjectSetup = await select(world);

		await expect(setup.planRemoval({ deleteHistory: true })).resolves.toEqual({
			status: 'foreign_content',
			names: [item],
		});
		expect(world.mutations).toEqual([]);
	});

	it.each<[string, string]>([
		['Collector.mjs', 'agent-vision/Collector.mjs'],
		['Collector-Errors.log', 'agent-vision/Collector-Errors.log'],
		['Events', 'agent-vision/Events/s1.jsonl'],
	])(
		'should delete nothing when %s appears after the preview',
		async (item: string, path: string) => {
			const world: World = await installed();
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planRemoval({ deleteHistory: true }));
			await world.disk.writeText(path, 'meu');

			await expect(setup.apply('demo')).resolves.toEqual({
				status: 'foreign_content',
				names: [item],
			});
			expect(world.mutations).toEqual([]);
		},
	);
});

describe('configuring and removing preserve third-party bytes and touch only known paths', () => {
	it.each<[string, string]>([
		[
			'there are hooks and permissions',
			'\uFEFF{\r\n  "env": { "A": "1" },\r\n  "permissions": {\r\n    "deny": [\r\n      "Read(./x)"\r\n    ]\r\n  },\r\n  "hooks": {\r\n    "Stop": [\r\n      { "hooks": [{ "type": "command", "command": "other" }] }\r\n    ]\r\n  }\r\n}\r\n',
		],
		['there are neither hooks nor permissions', '\uFEFF{\r\n\t"env": {}\r\n}\r\n'],
	])(
		'should restore the same bytes with byte order mark and CRLF when %s',
		async (_name: string, original: string) => {
			const world: World = createWorld({ [SETTINGS]: original, 'src/app.ts': 'x' });
			const bytes: number[] = await bytesOf(world.disk, SETTINGS);
			const setup: ProjectSetup = await select(world);
			previewOf(await setup.planInstall());
			await setup.apply('demo');
			const configured: string = (await filesOf(world.disk))[SETTINGS]!;

			await expect(remove(world, false)).resolves.toEqual({ status: 'applied' });

			expect(configured.startsWith('\uFEFF')).toBe(true);
			expect(configured.replaceAll('\r\n', '')).not.toContain('\n');
			expect(await bytesOf(world.disk, SETTINGS)).toEqual(bytes);
			expect(
				world.mutations
					.map((item: string) => item.slice(item.indexOf(' ') + 1))
					.filter((path: string) => !OWN_PATHS.includes(path)),
			).toEqual([]);
		},
	);
});

describe('removal is refused while the page is older than the project setup', () => {
	async function stalePreview(): Promise<{ world: World; setup: ProjectSetup }> {
		const world: World = await installed();
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: true }));
		world.dependencies.isAppStale = () => Promise.resolve(true);
		return { world, setup };
	}

	it('should delete nothing, forget nothing and not ask for write access', async () => {
		const world: World = await installed();
		const before: Record<string, string> = await filesOf(world.disk);
		let requests: number = 0;
		await changeGrant(world, {
			requestAccess: () => {
				requests += 1;
				return Promise.resolve(true);
			},
		});
		world.dependencies.isAppStale = () => Promise.resolve(true);

		await expect(remove(world, true)).resolves.toEqual({ status: 'stale_app' });

		expect(requests).toBe(0);
		await expectUntouched(world, before);
		expect(world.forgotten).toEqual([]);
	});

	it('should apply the same preview when the page is current again', async () => {
		const { world, setup } = await stalePreview();
		await expect(setup.apply('demo')).resolves.toEqual({ status: 'stale_app' });
		world.dependencies.isAppStale = () => Promise.resolve(false);

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });

		expect(world.forgotten).toEqual([{ historyKept: false }]);
	});
});

describe('a removal that stopped halfway can be repeated', () => {
	it('should finish when a file could not be deleted the first time', async () => {
		const world: World = await installed();
		world.intercept = (operation: Operation, path: string) =>
			operation === 'remove' && path === SCRIPT
				? Promise.reject(new Error('ocupado'))
				: Promise.resolve();
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: true }));
		await expect(setup.apply('demo')).resolves.toMatchObject({ status: 'incomplete' });
		world.intercept = () => Promise.resolve();

		previewOf(await setup.planRemoval({ deleteHistory: true }));

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });
		await expect(world.disk.exists(SCRIPT)).resolves.toBe(false);
		expect(world.forgotten).toEqual([{ historyKept: false }]);
	});

	it('should finish when the data folder is already gone and only the record is left', async () => {
		const world: World = await installed();
		const forget: ProjectSetupDependencies['forgetProject'] =
			world.dependencies.forgetProject.bind(world.dependencies);
		world.dependencies.forgetProject = () => Promise.reject(new Error('armazenamento'));
		const setup: ProjectSetup = await select(world);
		previewOf(await setup.planRemoval({ deleteHistory: true }));
		await expect(setup.apply('demo')).resolves.toMatchObject({ status: 'incomplete' });
		await expect(world.disk.entryKind('agent-vision')).resolves.toBeNull();
		world.dependencies.forgetProject = forget;

		previewOf(await setup.planRemoval({ deleteHistory: true }));

		await expect(setup.apply('demo')).resolves.toEqual({ status: 'applied' });
		expect(world.forgotten).toEqual([{ historyKept: false }]);
	});
});

describe('the chosen folder is refused when the check of global markers fails', () => {
	it.each<[string, string]>([
		['the root', ''],
		['the .claude folder', '.claude'],
	])(
		'should reject without writing when listing %s fails',
		async (_name: string, failing: string) => {
			for (const error of ['NotFoundError', 'TypeMismatchError']) {
				const world: World = createWorld({ [SETTINGS]: '{}' });
				const before: Record<string, string> = await filesOf(world.disk);
				await changeGrant(world, {
					open: () => ({
						...world.disk,
						listExisting: (path: string) =>
							path === failing
								? Promise.reject(new DOMException('sumiu', error))
								: world.disk.listExisting(path),
					}),
				});

				await expect(pickProjectRoot(world.dependencies)).rejects.toThrow('sumiu');
				await expectUntouched(world, before);
			}
		},
	);

	it('should accept a root without a .claude folder', async () => {
		const world: World = createWorld({ 'src/app.ts': 'x' });

		await expect(pickProjectRoot(world.dependencies)).resolves.toMatchObject({
			status: 'selected',
		});
	});

	it('should accept a root with an empty .claude folder', async () => {
		const world: World = createWorld();
		await world.disk.createDirectory('.claude');

		await expect(pickProjectRoot(world.dependencies)).resolves.toMatchObject({
			status: 'selected',
		});
	});

	it.each<[string, Record<string, string>]>([
		['is empty', {}],
		['is a project with its own files', { 'src/app.ts': 'x' }],
	])(
		'should accept a root named agent-vision that %s',
		async (_name: string, files: Record<string, string>) => {
			const world: World = createWorld(files);
			await changeGrant(world, { name: 'agent-vision' });

			await expect(pickProjectRoot(world.dependencies)).resolves.toMatchObject({
				status: 'selected',
			});
		},
	);
});

describe('a folder whose markers are not where they count is accepted', () => {
	it.each<[string]>([
		['projects/a.jsonl'],
		['agents/history.jsonl'],
		['agents/.credentials.json'],
		['credentials.json'],
		['history.json'],
	])('should accept a root holding %s', async (path: string) => {
		const world: World = createWorld({ [path]: 'x' });

		await expect(pickProjectRoot(world.dependencies)).resolves.toMatchObject({
			status: 'selected',
		});
	});

	it('should refuse a root whose .claude folder holds an empty projects folder', async () => {
		const world: World = createWorld();
		await world.disk.createDirectory('.claude/projects');

		await expect(pickProjectRoot(world.dependencies)).resolves.toEqual({
			status: 'global_folder',
		});
		expect(world.mutations).toEqual([]);
	});
});

describe('the global folder is refused without opening its private items', () => {
	it.each<[string]>([
		['.credentials.json'],
		['history.jsonl'],
		['.claude/.credentials.json'],
		['.claude/history.jsonl'],
		['.claude/projects/a.jsonl'],
	])('should not read %s', async (path: string) => {
		const world: World = createWorld({ [path]: 'x' });
		const reads: string[] = [];
		await changeGrant(world, {
			open: () => ({
				...world.disk,
				readText: (read: string) => {
					reads.push(read);
					return world.disk.readText(read);
				},
				readBytes: (read: string, offset: number) => {
					reads.push(read);
					return world.disk.readBytes(read, offset);
				},
			}),
		});

		await expect(pickProjectRoot(world.dependencies)).resolves.toEqual({
			status: 'global_folder',
		});

		expect(reads).toEqual([]);
	});
});

describe('the files of the previous installation are left alone', () => {
	const previous: Record<string, string> = {
		'.claude/settings.json': JSON.stringify({
			hooks: {
				Stop: [
					{
						hooks: [
							{
								type: 'command',
								command: 'node',
								args: ['${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs'],
							},
						],
					},
				],
			},
		}),
		'.claude/agent-vision/collector.mjs': 'antigo',
		'.claude/agent-vision/events/s1.jsonl': '{}\n',
	};

	it('should not change them when configuring and removing', async () => {
		const world: World = await installed(previous);

		await expect(remove(world, true)).resolves.toEqual({ status: 'applied' });

		const after: Record<string, string> = await filesOf(world.disk);
		for (const [path, content] of Object.entries(previous)) {
			expect(after[path]).toBe(content);
		}
	});
});

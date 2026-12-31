import { describe, expect, it, vi, type Mock } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../adapters/fs-memory/memory-project-folder';
import {
	FolderMissingError,
	type AccessMode,
	type FolderGrant,
	type FolderPicker,
} from '../ports/folder-picker';
import type { LiveFeed } from '../ports/live-feed';
import type { ProjectFolder } from '../ports/project-folder';
import type { Storage } from '../ports/storage';
import { HOOKS_VERSION } from './install/hooks';
import {
	createProjectCatalog,
	type ApplyResult,
	type CollectorUpdateResult,
	type ListedProject,
	type OpenedProject,
	type OpenResult,
	type PickRootResult,
	type ProjectCatalog,
	type ProjectReauthorization,
	type ProjectSetup,
	type SetupProject,
} from './project-catalog';

const COLLECTOR: string = '// agent-vision collector 1.1.0\n';
const OLD_COLLECTOR: string = '// agent-vision collector 1.0.0\n';
const SCRIPT: string = 'agent-vision/collector.mjs';
const SETTINGS: string = '.claude/settings.local.json';
const EVENT: string = 'agent-vision/events/s1.jsonl';
const DATA: string = 'agent-vision';

interface Root {
	key: string;
	name: string;
	disk: MemoryProjectFolder;
	granted: boolean;
	allows: boolean;
	available: boolean;
	queryError: Error | null;
	requestError: Error | null;
	availabilityError: Error | null;
	writeError: Error | null;
	tampered: string | null;
	onRequest: () => void;
	requests: string[];
	opens: string[];
	writes: string[];
}

interface Handle {
	root: Root;
	path: string;
}

interface StoredRecord {
	id: string;
	name: string;
	handle: Handle | null;
	hooksVersion: number | null;
	collector: { version: string; content: string } | null;
	setup?: string;
}

let serial: number = 0;

function createRoot(files: Record<string, string> = {}, name: string = 'loja'): Root {
	serial += 1;
	return {
		key: `root-${serial}`,
		name,
		disk: createMemoryProjectFolder(name, files),
		granted: true,
		allows: true,
		available: true,
		queryError: null,
		requestError: null,
		availabilityError: null,
		writeError: null,
		tampered: null,
		onRequest: (): void => undefined,
		requests: [],
		opens: [],
		writes: [],
	};
}

function viewOf(root: Root, base: string): ProjectFolder {
	const { disk }: Root = root;
	const full = (path: string): string =>
		base === '' ? path : path === '' ? base : `${base}/${path}`;
	return {
		name: base === '' ? root.name : base,
		list: (path: string) => disk.list(full(path)),
		listExisting: (path: string) => disk.listExisting(full(path)),
		exists: (path: string) => disk.exists(full(path)),
		entryKind: (path: string) => disk.entryKind(full(path)),
		stat: (path: string) => disk.stat(full(path)),
		readText: (path: string) => disk.readText(full(path)),
		readBytes: (path: string, offset: number) => disk.readBytes(full(path), offset),
		writeText: (path: string, content: string) => {
			if (root.writeError) return Promise.reject(root.writeError);
			root.writes.push(full(path));
			return disk.writeText(full(path), root.tampered ?? content);
		},
		replaceText: (path: string, expected: string | null, content: string) => {
			root.writes.push(full(path));
			return disk.replaceText(full(path), expected, content);
		},
		createDirectory: (path: string) => disk.createDirectory(full(path)),
		remove: (path: string) => disk.remove(full(path)),
	};
}

function grantOf(handle: Handle): FolderGrant {
	const { root, path }: Handle = handle;
	return {
		name: path === '' ? root.name : path,
		handle,
		isSameFolder: (other: FolderGrant) => {
			const target: Handle = other.handle as Handle;
			return Promise.resolve(target.root.key === root.key && target.path === path);
		},
		hasAccess: () =>
			root.queryError ? Promise.reject(root.queryError) : Promise.resolve(root.granted),
		isAvailable: () =>
			root.availabilityError
				? Promise.reject(root.availabilityError)
				: Promise.resolve(root.available),
		requestAccess: (mode: AccessMode) => {
			root.requests.push(`${path}:${mode}`);
			root.onRequest();
			if (root.requestError) return Promise.reject(root.requestError);
			root.granted = root.allows;
			return Promise.resolve(root.allows);
		},
		child: async (name: string): Promise<FolderGrant | null> =>
			(await viewOf(root, path).entryKind(name)) === 'directory'
				? grantOf({ root, path: name })
				: null,
		open: () => {
			root.opens.push(path);
			return viewOf(root, path);
		},
	};
}

interface Harness {
	catalog: ProjectCatalog;
	values: Map<string, unknown>;
	get: Mock<(key: string) => Promise<unknown>>;
	set: Mock<(key: string, value: unknown) => Promise<void>>;
	pick: Mock<FolderPicker['pick']>;
	choose(root: Root | null): void;
	reload(): ProjectCatalog;
}

function harness(initial?: unknown, createLiveFeed?: (grant: FolderGrant) => LiveFeed): Harness {
	const values: Map<string, unknown> = new Map<string, unknown>();
	if (initial !== undefined) values.set('projects', initial);
	const get: Harness['get'] = vi.fn((key: string) => Promise.resolve(values.get(key)));
	const set: Harness['set'] = vi.fn((key: string, value: unknown) => {
		values.set(key, value);
		return Promise.resolve();
	});
	const storage: Storage = {
		get,
		set,
		delete: (key: string) => {
			values.delete(key);
			return Promise.resolve();
		},
	};
	let next: Root | null = null;
	const pick: Harness['pick'] = vi.fn<FolderPicker['pick']>(() =>
		Promise.resolve(next ? grantOf({ root: next, path: '' }) : null),
	);
	const picker: FolderPicker = {
		pick,
		restore: (handle: unknown) =>
			typeof handle === 'object' && handle !== null && 'root' in handle
				? grantOf(handle as Handle)
				: null,
	};
	const reload = (): ProjectCatalog =>
		createProjectCatalog({ picker, storage, collector: COLLECTOR, createLiveFeed });
	return {
		catalog: reload(),
		values,
		get,
		set,
		pick,
		reload,
		choose: (root: Root | null) => {
			next = root;
		},
	};
}

const records = ({ values }: Harness): StoredRecord[] => values.get('projects') as StoredRecord[];

async function setupOf(
	context: Harness,
	root: Root,
	target: SetupProject | null = null,
): Promise<ProjectSetup> {
	context.choose(root);
	const result: PickRootResult = await context.catalog.pickRoot(target);
	if (result.status !== 'selected') throw new Error(`esperado selected, veio ${result.status}`);
	return result.setup;
}

async function configure(
	context: Harness,
	root: Root,
	name: string = 'loja',
	target: SetupProject | null = null,
): Promise<string> {
	const setup: ProjectSetup = await setupOf(context, root, target);
	await setup.planInstall();
	const result: ApplyResult = await setup.apply(name);
	if (result.status !== 'applied') throw new Error(`não aplicado: ${result.status}`);
	const again: ProjectSetup = await setupOf(context, root);
	return again.project!.id;
}

async function unconfigure(
	context: Harness,
	root: Root,
	id: string,
	deleteHistory: boolean,
): Promise<ApplyResult> {
	const [listed]: ListedProject[] = (await context.catalog.list()).filter(
		(project: ListedProject) => project.id === id,
	);
	const setup: ProjectSetup = await setupOf(context, root, listed!.target);
	await setup.planRemoval({ deleteHistory });
	return setup.apply(listed!.name);
}

interface Configured {
	context: Harness;
	root: Root;
	id: string;
}

async function configured(createLiveFeed?: (grant: FolderGrant) => LiveFeed): Promise<Configured> {
	const context: Harness = harness(undefined, createLiveFeed);
	const root: Root = createRoot();
	const id: string = await configure(context, root);
	root.requests = [];
	root.opens = [];
	root.writes = [];
	context.set.mockClear();
	context.pick.mockClear();
	return { context, root, id };
}

async function openReady(catalog: ProjectCatalog, id: string): Promise<OpenedProject> {
	const result: OpenResult = await catalog.open(id);
	if (result.status !== 'ready') throw new Error(`esperado ready, veio ${result.status}`);
	return result.project;
}

async function reauthorizationOf(
	catalog: ProjectCatalog,
	id: string,
): Promise<ProjectReauthorization> {
	const result: OpenResult = await catalog.open(id);
	if (result.status !== 'access_required') {
		throw new Error(`esperado access_required, veio ${result.status}`);
	}
	return result.reauthorization;
}

function change(context: Harness, changes: Partial<StoredRecord>): void {
	context.values.set(
		'projects',
		records(context).map((record: StoredRecord) => ({ ...record, ...changes })),
	);
}

describe('createProjectCatalog list', () => {
	it('should list nothing when no project was saved', async () => {
		await expect(harness().catalog.list()).resolves.toEqual([]);
	});

	it.each([[null], ['texto'], [7], [{ id: 'a' }]])(
		'should list nothing when the stored value is not a list: %j',
		async (stored: unknown) => {
			await expect(harness(stored).catalog.list()).resolves.toEqual([]);
		},
	);

	it('should ignore invalid records and keep the valid ones', async () => {
		const context: Harness = harness([
			null,
			'texto',
			{},
			{ id: 1, name: 'x', handle: null },
			{ id: 'sem-nome', handle: null },
			{ id: 'sem-handle', name: 'x' },
			{ id: 'ok', name: 'loja', handle: null },
		]);

		const listed: ListedProject[] = await context.catalog.list();

		expect(listed.map(({ id }: ListedProject) => id)).toEqual(['ok']);
	});
});

describe('createProjectCatalog configuring', () => {
	it('should save the project with only the data folder handle', async () => {
		const { context, id }: Configured = await configured();

		expect(records(context)).toEqual([
			{
				id,
				name: 'loja',
				handle: expect.objectContaining({ path: DATA }) as Handle,
				hooksVersion: HOOKS_VERSION,
				collector: { version: '1.1.0', content: COLLECTOR },
			},
		]);
	});

	it('should read the events after a reload without the root folder', async () => {
		const { context, root, id }: Configured = await configured();

		const project: OpenedProject = await openReady(context.reload(), id);

		expect(project.monitoring).toEqual({ status: 'configured', collectorAlert: null });
		expect(root.opens).toEqual([DATA]);
		expect(root.requests).toEqual([]);
		expect(context.pick).not.toHaveBeenCalled();
	});

	it('should not duplicate the project when it is configured again', async () => {
		const { context, root, id }: Configured = await configured();

		await expect(configure(context, root, 'outro nome')).resolves.toBe(id);

		expect(records(context).map(({ name }: StoredRecord) => name)).toEqual(['loja']);
	});

	it('should save nothing when the picker is cancelled', async () => {
		const context: Harness = harness();

		await expect(context.catalog.pickRoot()).resolves.toEqual({ status: 'cancelled' });

		expect(context.set).not.toHaveBeenCalled();
	});

	it('should save and write nothing when write access is denied', async () => {
		const context: Harness = harness();
		const root: Root = createRoot();
		root.allows = false;
		const setup: ProjectSetup = await setupOf(context, root);
		await setup.planInstall();

		await expect(setup.apply('loja')).resolves.toEqual({ status: 'access_denied' });

		expect(root.writes).toEqual([]);
		await expect(context.catalog.list()).resolves.toEqual([]);
	});

	it('should refuse the global folder without reading the storage', async () => {
		const context: Harness = harness();
		context.choose(createRoot({ 'history.jsonl': '{}\n' }));

		await expect(context.catalog.pickRoot()).resolves.toEqual({ status: 'global_folder' });

		expect(context.get).not.toHaveBeenCalled();
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should refuse the folder of another project and change nothing', async () => {
		const { context, id }: Configured = await configured();
		const other: Root = createRoot({}, 'api');
		const otherId: string = await configure(context, other, 'api');
		const before: StoredRecord[] = records(context);
		const [first]: ListedProject[] = await context.catalog.list();
		context.choose(other);

		await expect(context.catalog.pickRoot(first!.target)).resolves.toEqual({
			status: 'other_project',
			name: 'api',
		});

		expect([id, otherId]).toEqual(before.map((record: StoredRecord) => record.id));
		expect(records(context)).toBe(before);
	});

	it.each<[string, boolean, string]>([
		['is still there', true, 'other_folder'],
		['no longer exists', false, 'selected'],
	])(
		'should handle a new folder for a project whose folder %s',
		async (_name: string, available: boolean, status: string) => {
			const { context, root }: Configured = await configured();
			root.available = available;
			const [listed]: ListedProject[] = await context.catalog.list();
			context.choose(createRoot());

			await expect(context.catalog.pickRoot(listed!.target)).resolves.toMatchObject({
				status,
			});
		},
	);

	it('should refuse to configure when the stored project is newer than the page', async () => {
		const { context, root }: Configured = await configured();
		change(context, { hooksVersion: HOOKS_VERSION + 1 });
		const setup: ProjectSetup = await setupOf(context, root);
		await setup.planInstall();

		await expect(setup.apply('loja')).resolves.toEqual({ status: 'stale_app' });

		expect(root.writes).toEqual([]);
		expect(root.requests).toEqual([]);
	});
});

describe('createProjectCatalog removing the setup', () => {
	it('should keep the project as not configured with its history', async () => {
		const { context, root, id }: Configured = await configured();
		await root.disk.writeText(EVENT, '{}\n');

		await expect(unconfigure(context, root, id, false)).resolves.toEqual({
			status: 'applied',
		});

		await expect(context.catalog.list()).resolves.toMatchObject([
			{ id, name: 'loja', setup: 'not_configured' },
		]);
		await expect(openReady(context.catalog, id)).resolves.toMatchObject({
			monitoring: { status: 'not_configured', collectorAlert: null },
		});
		await expect(root.disk.exists(SCRIPT)).resolves.toBe(false);
	});

	it('should ask for the setup again when the removed project has no history', async () => {
		const { context, root, id }: Configured = await configured();
		await unconfigure(context, root, id, false);

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'setup_required',
			reason: 'not_configured',
		});
	});

	it('should take the project off the list when the history is erased', async () => {
		const { context, root, id }: Configured = await configured();
		await root.disk.writeText(EVENT, '{}\n');

		await expect(unconfigure(context, root, id, true)).resolves.toEqual({ status: 'applied' });

		await expect(context.catalog.list()).resolves.toEqual([]);
		await expect(root.disk.exists(DATA)).resolves.toBe(false);
	});

	it('should delete nothing when the stored project became newer than the page', async () => {
		const { context, root, id }: Configured = await configured();
		const [listed]: ListedProject[] = await context.catalog.list();
		const setup: ProjectSetup = await setupOf(context, root, listed!.target);
		await setup.planRemoval({ deleteHistory: true });
		change(context, { collector: { version: '2.0.0', content: 'novo' } });

		await expect(setup.apply(listed!.name)).resolves.toEqual({ status: 'stale_app' });

		expect(root.requests).toEqual([]);
		await expect(root.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
		expect(records(context).map((record: StoredRecord) => record.id)).toEqual([id]);
	});
});

describe('createProjectCatalog opening a project', () => {
	it('should report not found for an unknown project', async () => {
		await expect(harness().catalog.open('nada')).resolves.toEqual({ status: 'not_found' });
	});

	it('should report not found when the saved handle cannot be restored', async () => {
		const context: Harness = harness([{ id: 'velho', name: 'velho', handle: 'perdido' }]);

		await expect(context.catalog.open('velho')).resolves.toEqual({ status: 'not_found' });
	});

	it('should ask for the setup when there is no saved folder', async () => {
		const context: Harness = harness([{ id: 'a', name: 'loja', handle: null }]);

		await expect(context.catalog.open('a')).resolves.toMatchObject({
			status: 'setup_required',
			reason: 'not_configured',
		});
	});

	it('should require access without reading or requesting it', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
			reauthorization: { id, name: 'loja' },
		});

		expect([root.requests, root.opens]).toEqual([[], []]);
	});

	it('should open the project after read access is granted again', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;

		await expect((await reauthorizationOf(context.catalog, id)).confirm()).resolves.toBe(true);

		expect(root.requests).toEqual([`${DATA}:read`]);
		await expect(context.catalog.open(id)).resolves.toMatchObject({ status: 'ready' });
		expect(context.pick).not.toHaveBeenCalled();
	});

	it('should stay without access and save nothing when it is denied', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;
		root.allows = false;

		await expect((await reauthorizationOf(context.catalog, id)).confirm()).resolves.toBe(false);

		expect(context.set).not.toHaveBeenCalled();
		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});
	});

	it('should report a missing folder without opening it when it is not available', async () => {
		const { context, root, id }: Configured = await configured();
		root.available = false;

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'folder_missing',
			name: 'loja',
		});

		expect(root.opens).toEqual([]);
	});

	it('should report a missing folder when querying the permission finds nothing', async () => {
		const { context, root, id }: Configured = await configured();
		root.queryError = new FolderMissingError();

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'folder_missing',
		});
	});

	it('should remember the missing folder when requesting access finds nothing', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;
		root.requestError = new FolderMissingError();
		const reauthorization: ProjectReauthorization = await reauthorizationOf(
			context.catalog,
			id,
		);

		await expect(reauthorization.confirm()).rejects.toBeInstanceOf(FolderMissingError);

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'folder_missing',
		});
	});

	it('should request access before any other work when confirming', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;
		const reauthorization: ProjectReauthorization = await reauthorizationOf(
			context.catalog,
			id,
		);
		context.get.mockClear();

		const pending: Promise<boolean> = reauthorization.confirm();

		expect(root.requests).toEqual([`${DATA}:read`]);
		expect(context.get).not.toHaveBeenCalled();
		await pending;
	});

	it('should not mark the folder as missing when requesting access fails otherwise', async () => {
		const { context, root, id }: Configured = await configured();
		root.granted = false;
		root.requestError = new Error('inesperado');

		await expect((await reauthorizationOf(context.catalog, id)).confirm()).rejects.toThrow(
			'inesperado',
		);

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});
	});

	it.each<[string, boolean]>([
		['the record is still saved', false],
		['the record was dropped from the storage meanwhile', true],
	])(
		'should forget the missing folder when the project is configured again and %s',
		async (_name: string, isDropped: boolean) => {
			const { context, root, id }: Configured = await configured();
			root.granted = false;
			root.requestError = new FolderMissingError();
			await expect(
				(await reauthorizationOf(context.catalog, id)).confirm(),
			).rejects.toBeInstanceOf(FolderMissingError);
			const [listed]: ListedProject[] = await context.catalog.list();
			const moved: Root = createRoot();
			const setup: ProjectSetup = await setupOf(context, moved, listed!.target);
			await setup.planInstall();
			if (isDropped) context.values.set('projects', []);

			await expect(setup.apply('loja')).resolves.toEqual({ status: 'applied' });
			moved.granted = false;

			await expect(context.catalog.open(id)).resolves.toMatchObject({
				status: 'access_required',
			});
		},
	);

	it.each<['queryError' | 'availabilityError']>([['queryError'], ['availabilityError']])(
		'should reject when the check fails with an unexpected %s',
		async (field: 'queryError' | 'availabilityError') => {
			const { context, root, id }: Configured = await configured();
			root[field] = new Error('inesperado');

			await expect(context.catalog.open(id)).rejects.toThrow('inesperado');
		},
	);

	it.each<[string, string | null, string]>([
		['changed', 'alterado', 'collector_changed'],
		['missing', null, 'missing_collector'],
	])(
		'should report the collector as %s',
		async (_name: string, content: string | null, status: string) => {
			const { context, root, id }: Configured = await configured();
			if (content === null) await root.disk.remove(SCRIPT);
			else await root.disk.writeText(SCRIPT, content);

			await expect(openReady(context.catalog, id)).resolves.toMatchObject({
				monitoring: { status, collectorAlert: status },
			});
		},
	);

	it('should report the page as outdated when the stored project is newer', async () => {
		const { context, id }: Configured = await configured();
		change(context, { hooksVersion: HOOKS_VERSION + 1 });

		await expect(openReady(context.catalog, id)).resolves.toMatchObject({
			monitoring: { status: 'stale_app' },
		});
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should bring the record up to date when the file is already current', async () => {
		const { context, id }: Configured = await configured();
		change(context, { collector: { version: '1.0.0', content: OLD_COLLECTOR } });

		await openReady(context.catalog, id);

		expect(records(context)[0]!.collector).toEqual({ version: '1.1.0', content: COLLECTOR });
	});
});

describe('createProjectCatalog migrating the old access', () => {
	function oldAccess(): { context: Harness; other: object } {
		const old: Root = createRoot({}, 'x');
		const other: object = { id: 7, extra: 'preservado' };
		const context: Harness = harness([
			{
				id: 'a',
				name: 'loja',
				handle: { root: { ...old, name: '.claude' }, path: '' },
				hooksVersion: 1,
				collector: { version: '1.0.0', content: OLD_COLLECTOR },
			},
			other,
		]);
		return { context, other };
	}

	it('should drop the access to the old folder and mark the project', async () => {
		const { context, other }: { context: Harness; other: object } = oldAccess();

		await expect(context.catalog.list()).resolves.toMatchObject([
			{ id: 'a', name: 'loja', setup: 'old_access', target: { folder: null } },
		]);

		expect(context.values.get('projects')).toEqual([
			{
				id: 'a',
				name: 'loja',
				handle: null,
				hooksVersion: null,
				collector: null,
				setup: 'old_access',
			},
			other,
		]);
	});

	it('should ask for the setup when the migrated project is opened', async () => {
		const { context }: { context: Harness } = oldAccess();

		await expect(context.catalog.open('a')).resolves.toMatchObject({
			status: 'setup_required',
			reason: 'old_access',
			name: 'loja',
		});
	});

	it('should keep the identity when the migrated project is configured again', async () => {
		const { context }: { context: Harness } = oldAccess();
		const [listed]: ListedProject[] = await context.catalog.list();
		const setup: ProjectSetup = await setupOf(context, createRoot(), listed!.target);
		await setup.planInstall();

		await expect(setup.apply('outro')).resolves.toEqual({ status: 'applied' });

		await expect(context.catalog.list()).resolves.toMatchObject([
			{ id: 'a', name: 'loja', setup: null },
		]);
	});
});

describe('createProjectCatalog updating the collector', () => {
	async function outdated(): Promise<Configured> {
		const made: Configured = await configured();
		await made.root.disk.writeText(SCRIPT, OLD_COLLECTOR);
		change(made.context, { collector: { version: '1.0.0', content: OLD_COLLECTOR } });
		made.root.granted = false;
		return made;
	}

	it('should replace only the collector after write access to the data folder', async () => {
		const { context, root, id }: Configured = await outdated();

		await expect(context.catalog.updateCollector(id)).resolves.toEqual({ status: 'applied' });

		expect(root.requests).toEqual([`${DATA}:readwrite`]);
		expect(root.writes).toEqual([SCRIPT]);
		await expect(root.disk.readText(SCRIPT)).resolves.toBe(COLLECTOR);
		expect(records(context)[0]!.collector).toEqual({ version: '1.1.0', content: COLLECTOR });
		await expect(openReady(context.catalog, id)).resolves.toMatchObject({
			monitoring: { status: 'configured' },
		});
	});

	it('should write nothing when write access is denied', async () => {
		const { context, root, id }: Configured = await outdated();
		root.allows = false;

		await expect(context.catalog.updateCollector(id)).resolves.toEqual({
			status: 'access_denied',
		});

		expect(root.writes).toEqual([]);
	});

	it.each<[string, Partial<StoredRecord>, CollectorUpdateResult['status']]>([
		['the project is newer than the page', { hooksVersion: HOOKS_VERSION + 1 }, 'stale_app'],
		['the hooks are old', { hooksVersion: HOOKS_VERSION - 1 }, 'needs_root'],
		['the project is not configured', { setup: 'not_configured' }, 'needs_root'],
		['there is no saved folder', { handle: null }, 'needs_root'],
	])(
		'should not ask for access when %s',
		async (
			_name: string,
			changes: Partial<StoredRecord>,
			status: CollectorUpdateResult['status'],
		) => {
			const { context, root, id }: Configured = await outdated();
			change(context, changes);

			await expect(context.catalog.updateCollector(id)).resolves.toEqual({ status });

			expect([root.requests, root.writes]).toEqual([[], []]);
		},
	);

	it.each<[string, (context: Harness) => void, CollectorUpdateResult['status']]>([
		[
			'became newer than the page',
			(context: Harness) => change(context, { hooksVersion: HOOKS_VERSION + 1 }),
			'stale_app',
		],
		[
			'stopped being configured',
			(context: Harness) => change(context, { setup: 'not_configured' }),
			'needs_root',
		],
		[
			'was removed',
			(context: Harness) => void context.values.set('projects', []),
			'needs_root',
		],
	])(
		'should write nothing when the project %s while access was being asked',
		async (
			_name: string,
			meanwhile: (context: Harness) => void,
			status: CollectorUpdateResult['status'],
		) => {
			const { context, root, id }: Configured = await outdated();
			root.onRequest = (): void => meanwhile(context);

			await expect(context.catalog.updateCollector(id)).resolves.toEqual({ status });

			expect(root.requests).toEqual([`${DATA}:readwrite`]);
			expect(root.writes).toEqual([]);
		},
	);

	it('should report a failed verification and keep the record when the content differs', async () => {
		const { context, root, id }: Configured = await outdated();
		root.tampered = 'outro conteúdo';

		await expect(context.catalog.updateCollector(id)).resolves.toEqual({
			status: 'verification_failed',
		});

		expect(records(context)[0]!.collector).toEqual({
			version: '1.0.0',
			content: OLD_COLLECTOR,
		});
	});

	it('should report a failed verification when the write fails', async () => {
		const { context, root, id }: Configured = await outdated();
		root.writeError = new Error('disco cheio');

		await expect(context.catalog.updateCollector(id)).resolves.toEqual({
			status: 'verification_failed',
		});
	});

	it('should reject when the project is no longer saved', async () => {
		await expect(harness().catalog.updateCollector('nada')).rejects.toThrow(
			'não está mais salvo',
		);
	});
});

describe('createProjectCatalog remove and last opened', () => {
	it('should take only that project off the list without touching any folder', async () => {
		const { context, root, id }: Configured = await configured();
		const otherId: string = await configure(context, createRoot({}, 'api'), 'api');
		await context.catalog.markOpened(id);
		root.opens = [];
		root.requests = [];

		await context.catalog.remove(id);

		const listed: ListedProject[] = await context.catalog.list();
		expect(listed.map((project: ListedProject) => project.id)).toEqual([otherId]);
		expect([root.opens, root.requests]).toEqual([[], []]);
		await expect(context.catalog.lastOpened()).resolves.toBeNull();
		expect(context.values.has('lastProject')).toBe(false);
	});

	it('should keep the last opened project when another one is removed', async () => {
		const { context, id }: Configured = await configured();
		const otherId: string = await configure(context, createRoot({}, 'api'), 'api');
		await context.catalog.markOpened(otherId);

		await context.catalog.remove(id);

		await expect(context.catalog.lastOpened()).resolves.toBe(otherId);
		expect(context.values.get('lastProject')).toBe(otherId);
	});

	it('should remember the project marked most recently', async () => {
		const { context, id }: Configured = await configured();
		const otherId: string = await configure(context, createRoot({}, 'api'), 'api');

		await context.catalog.markOpened(otherId);
		await context.catalog.markOpened(id);

		await expect(context.catalog.lastOpened()).resolves.toBe(id);
	});

	it('should ignore a project that is not saved', async () => {
		const { context }: Configured = await configured();

		await context.catalog.markOpened('nada');

		expect(context.set).not.toHaveBeenCalled();
	});

	it.each([['nada'], [7], [{ id: 'a' }]])(
		'should not know the last project when the stored value is %j',
		async (value: unknown) => {
			const { context }: Configured = await configured();
			context.values.set('lastProject', value);

			await expect(context.catalog.lastOpened()).resolves.toBeNull();
		},
	);
});

describe('createProjectCatalog live feed', () => {
	const feed: LiveFeed = { subscribe: (): (() => void) => (): void => undefined };

	it('should create the live feed with the data folder when the project opens', async () => {
		const create: Mock<(grant: FolderGrant) => LiveFeed> = vi.fn<
			(grant: FolderGrant) => LiveFeed
		>((): LiveFeed => feed);
		const { context, id }: Configured = await configured(create);

		const project: OpenedProject = await openReady(context.catalog, id);

		expect(create).toHaveBeenCalledTimes(1);
		expect(create.mock.calls[0]?.[0].name).toBe(DATA);
		expect(project.live).toBe(feed);
	});

	it('should leave the live feed undefined when the dependency is not given', async () => {
		const { context, id }: Configured = await configured();

		await expect(openReady(context.catalog, id)).resolves.toMatchObject({ live: undefined });
	});

	it.each<[string, (root: Root) => void]>([
		['access was lost', (root: Root) => void (root.granted = false)],
		['the folder is gone', (root: Root) => void (root.available = false)],
	])(
		'should not create the live feed when %s',
		async (_name: string, lose: (root: Root) => void) => {
			const create: Mock<(grant: FolderGrant) => LiveFeed> = vi.fn<
				(grant: FolderGrant) => LiveFeed
			>((): LiveFeed => feed);
			const { context, root, id }: Configured = await configured(create);
			lose(root);

			await context.catalog.open(id);

			expect(create).not.toHaveBeenCalled();
		},
	);

	it('should not use the settings of the root when opening', async () => {
		const { context, root, id }: Configured = await configured();
		await root.disk.writeText(SETTINGS, 'quebrado');

		await expect(openReady(context.catalog, id)).resolves.toMatchObject({
			monitoring: { status: 'configured' },
		});
	});
});

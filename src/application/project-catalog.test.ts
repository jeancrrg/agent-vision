import { describe, expect, it, vi, type Mock } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../adapters/fs-memory/memory-project-folder';
import { FolderMissingError, type FolderGrant, type FolderPicker } from '../ports/folder-picker';
import type { LiveFeed } from '../ports/live-feed';
import type { ProjectFolder } from '../ports/project-folder';
import type { Storage } from '../ports/storage';
import type { ChangePlan, PlanResult } from './install/types';
import {
	createProjectCatalog,
	type AddResult,
	type OpenedProject,
	type OpenResult,
	type PickResult,
	type ProjectCatalog,
	type ProjectReauthorization,
	type ProjectSelection,
	type RelinkResult,
} from './project-catalog';

const COLLECTOR: string = '// agent-vision collector 1.0.0\n';

interface FakeFolder {
	key: string;
	name: string;
	folder: MemoryProjectFolder;
	granted: boolean;
	allows: boolean;
	available: boolean;
	queryError: Error | null;
	requestError: Error | null;
	availabilityError: Error | null;
	availabilityChecks: number;
	accessRequests: number;
	opens: number;
	comparisons: number;
	writes: string[];
	operations: string[];
}

interface Handle {
	fake: FakeFolder;
}

let serial: number = 0;

function fakeFolder(
	files: Record<string, string> = { 'agents/alpha.md': 'a' },
	name: string = '.claude',
): FakeFolder {
	serial += 1;
	return {
		key: `pasta-${serial}`,
		name,
		folder: createMemoryProjectFolder(name === '' ? 'vazio' : name, files),
		granted: false,
		allows: true,
		available: true,
		queryError: null,
		requestError: null,
		availabilityError: null,
		availabilityChecks: 0,
		accessRequests: 0,
		opens: 0,
		comparisons: 0,
		writes: [],
		operations: [],
	};
}

function recording(fake: FakeFolder): ProjectFolder {
	const folder: MemoryProjectFolder = fake.folder;
	const note = (operation: string, path: string): void => {
		fake.operations.push(`${operation} ${path}`);
	};
	return {
		...folder,
		list: (path: string) => {
			note('list', path);
			return folder.list(path);
		},
		exists: (path: string) => {
			note('exists', path);
			return folder.exists(path);
		},
		stat: (path: string) => {
			note('stat', path);
			return folder.stat(path);
		},
		readText: (path: string) => {
			note('readText', path);
			return folder.readText(path);
		},
		readBytes: (path: string, offset: number) => {
			note('readBytes', path);
			return folder.readBytes(path, offset);
		},
		writeText: (path: string, content: string) => {
			note('writeText', path);
			fake.writes.push(path);
			return folder.writeText(path, content);
		},
		createDirectory: (path: string) => {
			note('createDirectory', path);
			fake.writes.push(path);
			return folder.createDirectory(path);
		},
		remove: (path: string) => {
			note('remove', path);
			fake.writes.push(path);
			return folder.remove(path);
		},
	};
}

function grantOf(handle: Handle): FolderGrant {
	const { fake }: Handle = handle;
	return {
		name: fake.name,
		handle,
		isSameFolder: (other: FolderGrant) => {
			fake.comparisons += 1;
			return Promise.resolve((other.handle as Handle).fake.key === fake.key);
		},
		hasAccess: () =>
			fake.queryError ? Promise.reject(fake.queryError) : Promise.resolve(fake.granted),
		isAvailable: () => {
			fake.availabilityChecks += 1;
			return fake.availabilityError
				? Promise.reject(fake.availabilityError)
				: Promise.resolve(fake.available);
		},
		requestAccess: () => {
			fake.accessRequests += 1;
			if (fake.requestError) return Promise.reject(fake.requestError);
			fake.granted = fake.allows;
			return Promise.resolve(fake.allows);
		},
		open: () => {
			fake.opens += 1;
			return recording(fake);
		},
	};
}

interface Harness {
	catalog: ProjectCatalog;
	values: Map<string, unknown>;
	get: Mock<(key: string) => Promise<unknown>>;
	set: Mock<(key: string, value: unknown) => Promise<void>>;
	remove: Mock<(key: string) => Promise<void>>;
	pick: Mock<FolderPicker['pick']>;
	choose(fake: FakeFolder | null): void;
	handles: Handle[];
}

function harness(initial?: unknown, createLiveFeed?: (grant: FolderGrant) => LiveFeed): Harness {
	const values: Map<string, unknown> = new Map<string, unknown>();
	if (initial !== undefined) values.set('projects', initial);
	const get: Harness['get'] = vi.fn((key: string) => Promise.resolve(values.get(key)));
	const set: Harness['set'] = vi.fn((key: string, value: unknown) => {
		values.set(key, value);
		return Promise.resolve();
	});
	const remove: Harness['remove'] = vi.fn((key: string) => {
		values.delete(key);
		return Promise.resolve();
	});
	const storage: Storage = { get, set, delete: remove };
	const handles: Handle[] = [];
	let next: FakeFolder | null = null;
	const pick: Harness['pick'] = vi.fn<FolderPicker['pick']>(() => {
		if (!next) return Promise.resolve(null);
		const handle: Handle = { fake: next };
		handles.push(handle);
		return Promise.resolve(grantOf(handle));
	});
	const picker: FolderPicker = {
		pick,
		restore: (handle: unknown) =>
			typeof handle === 'object' && handle !== null && 'fake' in handle
				? grantOf(handle as Handle)
				: null,
	};
	return {
		catalog: createProjectCatalog({ picker, storage, collector: COLLECTOR, createLiveFeed }),
		values,
		get,
		set,
		remove,
		pick,
		handles,
		choose: (fake: FakeFolder | null) => {
			next = fake;
		},
	};
}

const MARKER_CHECKS: string[] = [
	'exists .credentials.json',
	'exists history.jsonl',
	'exists projects',
];

async function select({ catalog }: Harness): Promise<ProjectSelection> {
	const result: PickResult = await catalog.pick();
	if (result.status !== 'selected') throw new Error(`esperado selected, veio ${result.status}`);
	return result.selection;
}

async function addProject(context: Harness, fake: FakeFolder, name: string): Promise<string> {
	context.choose(fake);
	const result: AddResult = await (await select(context)).add(name);
	if (result.status !== 'added') throw new Error('não adicionado');
	return result.id;
}

async function reauthorizationOf({ catalog }: Harness): Promise<ProjectReauthorization> {
	const result: PickResult = await catalog.pick();
	if (result.status !== 'access_required') {
		throw new Error(`esperado access_required, veio ${result.status}`);
	}
	return result.reauthorization;
}

async function openReady(catalog: ProjectCatalog, id: string): Promise<OpenedProject> {
	const result: OpenResult = await catalog.open(id);
	if (result.status !== 'ready') throw new Error(`esperado ready, veio ${result.status}`);
	return result.project;
}

describe('createProjectCatalog', () => {
	it('should list nothing when no project was saved', async () => {
		await expect(harness().catalog.list()).resolves.toEqual([]);
	});

	it('should save the project with the given name only after access is confirmed', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder({ 'agents/a.md': '', 'agents/b.md': '' });
		context.choose(fake);

		const selection: ProjectSelection = await select(context);

		expect(fake.accessRequests).toBe(0);
		expect(fake.operations).toEqual(MARKER_CHECKS);
		expect(context.set).not.toHaveBeenCalled();

		const result: AddResult = await selection.add('loja');

		expect(result).toMatchObject({ status: 'added', agentCount: 2 });
		expect(fake.accessRequests).toBe(1);
		const id: string = (result as { id: string }).id;
		await expect(context.catalog.list()).resolves.toEqual([{ id, name: 'loja' }]);
		expect(context.values.get('projects')).toEqual([
			{ id, name: 'loja', handle: context.handles[0] },
		]);
		expect(fake.writes).toEqual([]);
	});

	it('should request access before any other asynchronous work when confirming', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		context.choose(fake);
		const selection: ProjectSelection = await select(context);

		const pending: Promise<AddResult> = selection.add('loja');

		expect(fake.accessRequests).toBe(1);
		await pending;
	});

	it('should save nothing and read nothing when access is denied', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		fake.allows = false;
		context.choose(fake);

		const result: AddResult = await (await select(context)).add('loja');

		expect(result).toEqual({ status: 'cancelled' });
		expect(context.set).not.toHaveBeenCalled();
		expect(fake.operations).toEqual(MARKER_CHECKS);
		await expect(context.catalog.list()).resolves.toEqual([]);
	});

	it('should report cancellation and save nothing when the picker is dismissed', async () => {
		const context: Harness = harness();

		await expect(context.catalog.pick()).resolves.toEqual({ status: 'cancelled' });

		expect(context.get).not.toHaveBeenCalled();
		expect(context.set).not.toHaveBeenCalled();
	});

	it.each(['meu-projeto', '.Claude', 'claude', '.claude-backup', 'agents', ''])(
		'should refuse the folder "%s" without calling anything on it',
		async (name: string) => {
			const context: Harness = harness();
			const fake: FakeFolder = fakeFolder({ 'agents/a.md': '' }, name);
			context.choose(fake);

			await expect(context.catalog.pick()).resolves.toEqual({
				status: 'wrong_folder',
				folderName: name,
			});

			expect([fake.accessRequests, fake.opens, fake.comparisons]).toEqual([0, 0, 0]);
			expect(context.get).not.toHaveBeenCalled();
			expect(context.set).not.toHaveBeenCalled();
		},
	);

	it('should add a project with zero agents when there is no agents folder', async () => {
		const context: Harness = harness();
		context.choose(fakeFolder({ 'settings.json': '{}' }));

		const result: AddResult = await (await select(context)).add('vazio');

		expect(result).toMatchObject({ status: 'added', agentCount: 0 });
		await expect(context.catalog.list()).resolves.toHaveLength(1);
	});

	it('should point to the existing project without duplicating when it has access', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		const id: string = await addProject(context, fake, 'loja');
		context.set.mockClear();

		await expect(context.catalog.pick()).resolves.toEqual({ status: 'existing', id });

		expect(context.set).not.toHaveBeenCalled();
		await expect(context.catalog.list()).resolves.toEqual([{ id, name: 'loja' }]);
	});

	it('should find the right project among several .claude folders', async () => {
		const context: Harness = harness();
		const first: FakeFolder = fakeFolder();
		const second: FakeFolder = fakeFolder();
		const firstId: string = await addProject(context, first, 'um');
		const secondId: string = await addProject(context, second, 'dois');
		expect(firstId).not.toBe(secondId);

		context.choose(second);
		await expect(context.catalog.pick()).resolves.toEqual({ status: 'existing', id: secondId });
		context.choose(first);
		await expect(context.catalog.pick()).resolves.toEqual({ status: 'existing', id: firstId });
		await expect(context.catalog.list()).resolves.toHaveLength(2);
	});

	it('should ask for confirmation without requesting access when access was lost', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		const id: string = await addProject(context, fake, 'loja');
		fake.granted = false;
		fake.accessRequests = 0;
		context.set.mockClear();

		const reauthorization: ProjectReauthorization = await reauthorizationOf(context);

		expect(reauthorization).toMatchObject({ id, name: 'loja' });
		expect(fake.accessRequests).toBe(0);
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should replace only the handle of that project when access is granted again', async () => {
		const context: Harness = harness();
		const other: FakeFolder = fakeFolder();
		const fake: FakeFolder = fakeFolder();
		const otherId: string = await addProject(context, other, 'outro');
		const id: string = await addProject(context, fake, 'loja');
		fake.granted = false;
		const reauthorization: ProjectReauthorization = await reauthorizationOf(context);

		await expect(reauthorization.confirm()).resolves.toBe(true);

		const stored: { id: string; name: string; handle: Handle }[] = context.values.get(
			'projects',
		) as { id: string; name: string; handle: Handle }[];
		expect(stored.map((record: { id: string }) => record.id)).toEqual([otherId, id]);
		expect(stored[0]!.handle).toBe(context.handles[0]);
		expect(stored[1]!.handle).toBe(context.handles[2]);
		expect(stored[1]!.name).toBe('loja');
	});

	it('should change nothing when access is denied again', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		await addProject(context, fake, 'loja');
		fake.granted = false;
		fake.allows = false;
		const reauthorization: ProjectReauthorization = await reauthorizationOf(context);
		context.set.mockClear();

		await expect(reauthorization.confirm()).resolves.toBe(false);

		expect(context.set).not.toHaveBeenCalled();
	});

	it('should ignore invalid records and keep the valid ones', async () => {
		const fake: FakeFolder = fakeFolder();
		const valid: unknown = { id: 'ok', name: 'loja', handle: { fake } };
		const context: Harness = harness([
			null,
			'texto',
			7,
			{},
			{ id: 1, name: 'x', handle: null },
			{ id: 'sem-nome', handle: null },
			{ id: 'sem-handle', name: 'x' },
			valid,
		]);

		await expect(context.catalog.list()).resolves.toEqual([{ id: 'ok', name: 'loja' }]);
		await expect(context.catalog.open('sem-handle')).resolves.toEqual({ status: 'not_found' });
	});

	it.each([[null], ['texto'], [7], [{ id: 'a' }]])(
		'should list nothing when the stored value is not a list: %j',
		async (stored: unknown) => {
			await expect(harness(stored).catalog.list()).resolves.toEqual([]);
		},
	);

	it('should skip a record whose handle cannot be restored', async () => {
		const context: Harness = harness([{ id: 'velho', name: 'velho', handle: 'perdido' }]);
		context.choose(fakeFolder());

		await expect(context.catalog.pick()).resolves.toMatchObject({ status: 'selected' });
		await expect(context.catalog.open('velho')).resolves.toEqual({ status: 'not_found' });
	});

	it('should report not found when opening an unknown project', async () => {
		await expect(harness().catalog.open('nada')).resolves.toEqual({ status: 'not_found' });
	});

	it('should require access without reading nor requesting it when opening', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		const id: string = await addProject(context, fake, 'loja');
		fake.granted = false;
		fake.accessRequests = 0;
		fake.opens = 0;

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
			reauthorization: { id, name: 'loja' },
		});

		expect([fake.accessRequests, fake.opens]).toEqual([0, 0]);
	});

	it('should write only settings.json and agent-vision/ when installing and removing', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder({
			'agents/a.md': 'agente',
			'settings.json': '{}\n',
			'outro.txt': 'intocado',
		});
		const id: string = await addProject(context, fake, 'loja');
		const project: OpenedProject = await openReady(context.catalog, id);
		expect(fake.writes).toEqual([]);

		const install: PlanResult = await project.installer.planInstall();
		const installPlan: ChangePlan = (install as { plan: ChangePlan }).plan;
		await project.installer.apply(installPlan, {
			gitignoreLines: installPlan.gitignoreLines,
		});
		const removal: PlanResult = await project.installer.planRemoval({ deleteHistory: true });
		await project.installer.apply((removal as { plan: ChangePlan }).plan, {
			gitignoreLines: [],
		});

		expect(fake.writes.length).toBeGreaterThan(3);
		expect(
			fake.writes.filter(
				(path: string) => path !== 'settings.json' && !path.startsWith('agent-vision/'),
			),
		).toEqual([]);
		await expect(fake.folder.readText('agents/a.md')).resolves.toBe('agente');
		await expect(fake.folder.readText('outro.txt')).resolves.toBe('intocado');
	});
});

describe('createProjectCatalog with the global .claude folder', () => {
	it.each<Record<string, string>>([
		{ '.credentials.json': 'segredo sintético' },
		{ 'history.jsonl': '{}\n' },
		{ 'projects/p/sessao.jsonl': '{}\n' },
		{ projects: 'arquivo' },
		{ '.credentials.json/a': 'x' },
		{ 'history.jsonl/a': 'x' },
		{ '.credentials.json': '', 'history.jsonl': '', 'projects/a': '' },
	])(
		'should refuse it without reading, asking for write or saving: %j',
		async (marker: Record<string, string>) => {
			const context: Harness = harness();
			const fake: FakeFolder = fakeFolder({ 'agents/a.md': '', ...marker });
			context.choose(fake);

			await expect(context.catalog.pick()).resolves.toEqual({ status: 'global_folder' });

			expect(fake.operations.length).toBeGreaterThan(0);
			expect(MARKER_CHECKS).toEqual(expect.arrayContaining(fake.operations));
			expect([fake.accessRequests, fake.comparisons]).toEqual([0, 0]);
			expect(context.get).not.toHaveBeenCalled();
			expect(context.set).not.toHaveBeenCalled();
		},
	);

	it('should refuse it when the projects folder is empty', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		await fake.folder.createDirectory('projects');
		context.choose(fake);

		await expect(context.catalog.pick()).resolves.toEqual({ status: 'global_folder' });
	});

	it.each<Record<string, string>>([
		{ 'agents/history.jsonl': '' },
		{ 'agent-vision/projects/a': '' },
		{ 'agents/.credentials.json': '' },
		{ 'credentials.json': '', 'history.json': '', 'projects.json': '', 'project/a': '' },
	])(
		'should accept the folder when no marker is at its root: %j',
		async (files: Record<string, string>) => {
			const context: Harness = harness();
			context.choose(fakeFolder(files));

			await expect(context.catalog.pick()).resolves.toMatchObject({ status: 'selected' });
		},
	);

	it('should refuse a saved project when its folder now has a marker', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		await addProject(context, fake, 'loja');
		await fake.folder.writeText('history.jsonl', '');
		context.set.mockClear();
		context.get.mockClear();
		fake.accessRequests = 0;

		await expect(context.catalog.pick()).resolves.toEqual({ status: 'global_folder' });

		expect(fake.accessRequests).toBe(0);
		expect(context.get).not.toHaveBeenCalled();
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should not accept the folder when the check fails', async () => {
		const context: Harness = harness();
		const fake: FakeFolder = fakeFolder();
		fake.folder.exists = () => Promise.reject(new DOMException('negado', 'NotAllowedError'));
		context.choose(fake);

		await expect(context.catalog.pick()).rejects.toThrow('negado');

		expect(fake.accessRequests).toBe(0);
		expect(context.get).not.toHaveBeenCalled();
		expect(context.set).not.toHaveBeenCalled();
	});
});

interface StoredRecord {
	id: string;
	name: string;
	handle: Handle;
}

interface Saved {
	context: Harness;
	fake: FakeFolder;
	id: string;
}

async function saved(): Promise<Saved> {
	const context: Harness = harness();
	const fake: FakeFolder = fakeFolder();
	const id: string = await addProject(context, fake, 'loja');
	fake.accessRequests = 0;
	fake.opens = 0;
	fake.availabilityChecks = 0;
	fake.operations = [];
	context.set.mockClear();
	context.get.mockClear();
	return { context, fake, id };
}

const stored = ({ values }: Harness): StoredRecord[] => values.get('projects') as StoredRecord[];

async function expiredOf(catalog: ProjectCatalog, id: string): Promise<ProjectReauthorization> {
	const result: OpenResult = await catalog.open(id);
	if (result.status !== 'access_required') {
		throw new Error(`esperado access_required, veio ${result.status}`);
	}
	return result.reauthorization;
}

async function relinked(catalog: ProjectCatalog, id: string): Promise<ProjectReauthorization> {
	const result: RelinkResult = await catalog.relink(id);
	if (result.status !== 'selected') throw new Error(`esperado selected, veio ${result.status}`);
	return result.reauthorization;
}

describe('createProjectCatalog when reopening a project', () => {
	it('should open without picking a folder again when access is granted again', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.granted = false;
		context.pick.mockClear();
		const reauthorization: ProjectReauthorization = await expiredOf(context.catalog, id);

		const pending: Promise<boolean> = reauthorization.confirm();

		expect(fake.accessRequests).toBe(1);
		await expect(pending).resolves.toBe(true);
		await expect(context.catalog.open(id)).resolves.toMatchObject({ status: 'ready' });
		expect(context.pick).not.toHaveBeenCalled();
	});

	it('should stay expired and save nothing when access is denied', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.granted = false;
		fake.allows = false;

		await expect((await expiredOf(context.catalog, id)).confirm()).resolves.toBe(false);

		expect(context.set).not.toHaveBeenCalled();
		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});
	});

	it('should report a missing folder without opening it when it is not available', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.available = false;

		await expect(context.catalog.open(id)).resolves.toEqual({
			status: 'folder_missing',
			name: 'loja',
		});

		expect([fake.opens, fake.accessRequests]).toEqual([0, 0]);
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should report a missing folder when querying the permission finds nothing', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.queryError = new FolderMissingError();

		await expect(context.catalog.open(id)).resolves.toEqual({
			status: 'folder_missing',
			name: 'loja',
		});

		expect([fake.opens, fake.availabilityChecks]).toEqual([0, 0]);
	});

	it('should remember the missing folder when requesting access finds nothing', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.granted = false;
		fake.requestError = new FolderMissingError();
		const reauthorization: ProjectReauthorization = await expiredOf(context.catalog, id);

		await expect(reauthorization.confirm()).rejects.toBeInstanceOf(FolderMissingError);

		await expect(context.catalog.open(id)).resolves.toEqual({
			status: 'folder_missing',
			name: 'loja',
		});
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should forget the missing folder when a new one is released', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.granted = false;
		fake.requestError = new FolderMissingError();
		await expect((await expiredOf(context.catalog, id)).confirm()).rejects.toBeInstanceOf(
			FolderMissingError,
		);
		const moved: FakeFolder = fakeFolder();
		context.choose(moved);

		await expect((await relinked(context.catalog, id)).confirm()).resolves.toBe(true);
		moved.granted = false;

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});
	});

	it('should not mark the folder as missing when requesting access fails otherwise', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.granted = false;
		fake.requestError = new Error('inesperado');

		await expect((await expiredOf(context.catalog, id)).confirm()).rejects.toThrow(
			'inesperado',
		);

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});
	});

	it.each<['queryError' | 'availabilityError']>([['queryError'], ['availabilityError']])(
		'should reject when the check fails with an unexpected %s',
		async (field: 'queryError' | 'availabilityError') => {
			const { context, fake, id }: Saved = await saved();
			fake[field] = new Error('inesperado');

			await expect(context.catalog.open(id)).rejects.toThrow('inesperado');
		},
	);

	it('should offer to release access when the same folder is picked and the saved one is gone', async () => {
		const { context, fake, id }: Saved = await saved();
		fake.queryError = new FolderMissingError();
		context.choose(fake);

		await expect(context.catalog.pick()).resolves.toMatchObject({
			status: 'access_required',
			reauthorization: { id, name: 'loja' },
		});
	});
});

describe('createProjectCatalog relink', () => {
	it('should open the picker before reading the storage', async () => {
		const { context, id }: Saved = await saved();
		context.choose(fakeFolder());
		context.pick.mockClear();

		const pending: Promise<RelinkResult> = context.catalog.relink(id);

		expect(context.pick).toHaveBeenCalledOnce();
		expect(context.get).not.toHaveBeenCalled();
		await pending;
	});

	it('should change nothing when the picker is cancelled', async () => {
		const { context, id }: Saved = await saved();
		context.choose(null);

		await expect(context.catalog.relink(id)).resolves.toEqual({ status: 'cancelled' });

		expect(context.set).not.toHaveBeenCalled();
	});

	it('should refuse a folder not named .claude without calling anything on it', async () => {
		const { context, id }: Saved = await saved();
		const other: FakeFolder = fakeFolder({ 'agents/a.md': '' }, 'loja');
		context.choose(other);

		await expect(context.catalog.relink(id)).resolves.toEqual({
			status: 'wrong_folder',
			folderName: 'loja',
		});

		expect([other.accessRequests, other.opens, other.comparisons]).toEqual([0, 0, 0]);
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should refuse the global folder without reading, asking for write or saving', async () => {
		const { context, id }: Saved = await saved();
		const global: FakeFolder = fakeFolder({ 'history.jsonl': '{}\n' });
		context.choose(global);

		await expect(context.catalog.relink(id)).resolves.toEqual({ status: 'global_folder' });

		expect(MARKER_CHECKS).toEqual(expect.arrayContaining(global.operations));
		expect([global.accessRequests, global.comparisons]).toEqual([0, 0]);
		expect(context.set).not.toHaveBeenCalled();
	});

	it('should refuse a folder that belongs to another project and name it', async () => {
		const { context, id }: Saved = await saved();
		const other: FakeFolder = fakeFolder();
		await addProject(context, other, 'api');
		const before: StoredRecord[] = stored(context);
		context.set.mockClear();
		context.choose(other);

		await expect(context.catalog.relink(id)).resolves.toEqual({
			status: 'other_project',
			name: 'api',
		});

		expect(context.set).not.toHaveBeenCalled();
		expect(stored(context)).toBe(before);
	});

	it('should replace only the folder of the project when access to the new one is granted', async () => {
		const { context, id }: Saved = await saved();
		const otherId: string = await addProject(context, fakeFolder(), 'api');
		const moved: FakeFolder = fakeFolder({ 'agents/a.md': '', 'agents/b.md': '' });
		context.set.mockClear();
		context.choose(moved);

		const reauthorization: ProjectReauthorization = await relinked(context.catalog, id);

		expect(moved.accessRequests).toBe(0);
		expect(context.set).not.toHaveBeenCalled();

		const pending: Promise<boolean> = reauthorization.confirm();
		expect(moved.accessRequests).toBe(1);
		await expect(pending).resolves.toBe(true);

		expect(stored(context).map(({ id, name }: StoredRecord) => [id, name])).toEqual([
			[id, 'loja'],
			[otherId, 'api'],
		]);
		expect(stored(context)[0]!.handle.fake).toBe(moved);
		await expect(openReady(context.catalog, id)).resolves.toMatchObject({ agentCount: 2 });
		expect(moved.writes).toEqual([]);
	});

	it('should accept the folder the project already has', async () => {
		const { context, fake, id }: Saved = await saved();
		context.choose(fake);

		await expect(context.catalog.relink(id)).resolves.toMatchObject({
			status: 'selected',
			reauthorization: { id, name: 'loja' },
		});
	});

	it('should save nothing when access to the new folder is denied', async () => {
		const { context, id }: Saved = await saved();
		const moved: FakeFolder = fakeFolder();
		moved.allows = false;
		context.choose(moved);

		await expect((await relinked(context.catalog, id)).confirm()).resolves.toBe(false);

		expect(context.set).not.toHaveBeenCalled();
	});

	it('should reject when the project is no longer saved', async () => {
		const { context, id }: Saved = await saved();
		await context.catalog.remove(id);
		context.choose(fakeFolder());

		await expect(context.catalog.relink(id)).rejects.toThrow('não está mais salvo');
	});
});

describe('createProjectCatalog remove', () => {
	it('should take only that project off the list without touching any folder', async () => {
		const { context, fake, id }: Saved = await saved();
		const other: FakeFolder = fakeFolder();
		const otherId: string = await addProject(context, other, 'api');
		fake.operations = [];
		fake.accessRequests = 0;
		fake.availabilityChecks = 0;

		await context.catalog.remove(id);

		await expect(context.catalog.list()).resolves.toEqual([{ id: otherId, name: 'api' }]);
		expect(fake.operations).toEqual([]);
		expect([fake.accessRequests, fake.availabilityChecks, fake.opens]).toEqual([0, 0, 0]);
		await expect(fake.folder.readText('agents/alpha.md')).resolves.toBe('a');
		await expect(context.catalog.open(id)).resolves.toEqual({ status: 'not_found' });
	});

	it('should forget the last project when that project is removed', async () => {
		const { context, id }: Saved = await saved();
		await context.catalog.markOpened(id);

		await context.catalog.remove(id);

		expect(context.values.has('lastProject')).toBe(false);
		await expect(context.catalog.lastOpened()).resolves.toBeNull();
	});

	it('should keep the last project when another one is removed', async () => {
		const { context, id }: Saved = await saved();
		const otherId: string = await addProject(context, fakeFolder(), 'api');
		await context.catalog.markOpened(otherId);

		await context.catalog.remove(id);

		expect(context.remove).not.toHaveBeenCalled();
		await expect(context.catalog.lastOpened()).resolves.toBe(otherId);
	});
});

describe('createProjectCatalog last opened project', () => {
	it('should be unknown when no project was opened', async () => {
		const { context }: Saved = await saved();

		await expect(context.catalog.lastOpened()).resolves.toBeNull();
	});

	it('should be the project marked most recently', async () => {
		const { context, id }: Saved = await saved();
		const otherId: string = await addProject(context, fakeFolder(), 'api');

		await context.catalog.markOpened(otherId);
		await context.catalog.markOpened(id);

		await expect(context.catalog.lastOpened()).resolves.toBe(id);
	});

	it('should not change when a project is opened without being marked', async () => {
		const { context, id }: Saved = await saved();

		await context.catalog.open(id);

		expect(context.set).not.toHaveBeenCalled();
		await expect(context.catalog.lastOpened()).resolves.toBeNull();
	});

	it('should ignore a project that is not saved', async () => {
		const { context }: Saved = await saved();

		await context.catalog.markOpened('nada');

		expect(context.set).not.toHaveBeenCalled();
	});

	it.each([['nada'], [7], [{ id: 'a' }]])(
		'should be unknown when the stored value is %j',
		async (value: unknown) => {
			const { context }: Saved = await saved();
			context.values.set('lastProject', value);

			await expect(context.catalog.lastOpened()).resolves.toBeNull();
		},
	);
});

describe('createProjectCatalog live feed', () => {
	interface LiveContext {
		context: Harness;
		fake: FakeFolder;
		id: string;
		feed: LiveFeed;
		create: Mock<(grant: FolderGrant) => LiveFeed>;
	}

	async function liveContext(): Promise<LiveContext> {
		const feed: LiveFeed = { subscribe: (): (() => void) => (): void => undefined };
		const create: Mock<(grant: FolderGrant) => LiveFeed> = vi.fn<
			(grant: FolderGrant) => LiveFeed
		>((): LiveFeed => feed);
		const context: Harness = harness(undefined, create);
		const fake: FakeFolder = fakeFolder();
		const id: string = await addProject(context, fake, 'loja');
		return { context, fake, id, feed, create };
	}

	it('should create the live feed with the restored grant and expose it when the project opens', async () => {
		const { context, id, feed, create }: LiveContext = await liveContext();

		const project: OpenedProject = await openReady(context.catalog, id);

		expect(create).toHaveBeenCalledTimes(1);
		const grant: FolderGrant | undefined = create.mock.calls[0]?.[0];
		expect(grant?.handle).toBe(context.handles[0]);
		expect(grant?.name).toBe('.claude');
		expect(project.live).toBe(feed);
	});

	it('should create a new live feed when the project opens again', async () => {
		const { context, id, create }: LiveContext = await liveContext();

		await openReady(context.catalog, id);
		await openReady(context.catalog, id);

		expect(create).toHaveBeenCalledTimes(2);
	});

	it('should leave the live feed undefined when the dependency is not given', async () => {
		const context: Harness = harness();
		const id: string = await addProject(context, fakeFolder(), 'loja');

		const project: OpenedProject = await openReady(context.catalog, id);

		expect(project.live).toBeUndefined();
	});

	it('should not create the live feed when access expired', async () => {
		const { context, fake, id, create }: LiveContext = await liveContext();
		fake.granted = false;

		await expect(context.catalog.open(id)).resolves.toMatchObject({
			status: 'access_required',
		});

		expect(create).not.toHaveBeenCalled();
	});

	it('should not create the live feed when the folder is no longer available', async () => {
		const { context, fake, id, create }: LiveContext = await liveContext();
		fake.available = false;

		await expect(context.catalog.open(id)).resolves.toMatchObject({ status: 'folder_missing' });

		expect(create).not.toHaveBeenCalled();
	});

	it('should not create the live feed when querying the permission finds no folder', async () => {
		const { context, fake, id, create }: LiveContext = await liveContext();
		fake.queryError = new FolderMissingError();

		await expect(context.catalog.open(id)).resolves.toMatchObject({ status: 'folder_missing' });

		expect(create).not.toHaveBeenCalled();
	});

	it('should not create the live feed when the project is not found', async () => {
		const { context, create }: LiveContext = await liveContext();

		await expect(context.catalog.open('nada')).resolves.toEqual({ status: 'not_found' });

		expect(create).not.toHaveBeenCalled();
	});

	it('should not create the live feed when the saved handle cannot be restored', async () => {
		const create: Mock<(grant: FolderGrant) => LiveFeed> =
			vi.fn<(grant: FolderGrant) => LiveFeed>();
		const context: Harness = harness(
			[{ id: 'velho', name: 'velho', handle: 'perdido' }],
			create,
		);

		await expect(context.catalog.open('velho')).resolves.toEqual({ status: 'not_found' });

		expect(create).not.toHaveBeenCalled();
	});
});

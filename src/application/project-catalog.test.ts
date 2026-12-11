import { describe, expect, it, vi, type Mock } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../adapters/fs-memory/memory-project-folder';
import type { FolderGrant, FolderPicker } from '../ports/folder-picker';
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
} from './project-catalog';

const COLLECTOR: string = '// agent-vision collector 1.0.0\n';

interface FakeFolder {
	key: string;
	name: string;
	folder: MemoryProjectFolder;
	granted: boolean;
	allows: boolean;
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
		hasAccess: () => Promise.resolve(fake.granted),
		requestAccess: () => {
			fake.accessRequests += 1;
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
	choose(fake: FakeFolder | null): void;
	handles: Handle[];
}

function harness(initial?: unknown): Harness {
	const values: Map<string, unknown> = new Map<string, unknown>();
	if (initial !== undefined) values.set('projects', initial);
	const get: Harness['get'] = vi.fn((key: string) => Promise.resolve(values.get(key)));
	const set: Harness['set'] = vi.fn((key: string, value: unknown) => {
		values.set(key, value);
		return Promise.resolve();
	});
	const storage: Storage = { get, set, delete: () => Promise.resolve() };
	const handles: Handle[] = [];
	let next: FakeFolder | null = null;
	const picker: FolderPicker = {
		pick: () => {
			if (!next) return Promise.resolve(null);
			const handle: Handle = { fake: next };
			handles.push(handle);
			return Promise.resolve(grantOf(handle));
		},
		restore: (handle: unknown) =>
			typeof handle === 'object' && handle !== null && 'fake' in handle
				? grantOf(handle as Handle)
				: null,
	};
	return {
		catalog: createProjectCatalog({ picker, storage, collector: COLLECTOR }),
		values,
		get,
		set,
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

		await expect(context.catalog.open(id)).resolves.toEqual({ status: 'access_required' });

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

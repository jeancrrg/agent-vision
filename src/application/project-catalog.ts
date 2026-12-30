import { FolderMissingError, type FolderGrant, type FolderPicker } from '../ports/folder-picker';
import type { DirectoryEntry, ProjectFolder } from '../ports/project-folder';
import type { Storage } from '../ports/storage';
import { holdsText, SETUP_PATHS } from './install/folder-state';
import { HOOKS_VERSION } from './install/hooks';
import { pickProjectRoot } from './install/project-setup';
import { EVENT_FILE } from './install/setup-plan';
import type {
	PickRootResult,
	ProjectSetupDependencies,
	SetupProject,
	SetupRegistration,
} from './install/setup-types';
import type { LiveFeed } from './live-feed';
import {
	COLLECTOR_FILE,
	embeddedCollector,
	inspectMonitoring,
	isNewerThanPage,
	type Monitoring,
	type RecordedCollector,
} from './monitoring';

export { FolderMissingError };
export type {
	ApplyResult,
	PickRootResult,
	PreviewFile,
	ProjectSetup,
	SetupPlanResult,
	SetupPreview,
	SetupProject,
} from './install/setup-types';
export type { CollectorAlert, Monitoring, MonitoringStatus } from './monitoring';

const PROJECTS_KEY: string = 'projects';
const LAST_PROJECT_KEY: string = 'lastProject';
const EVENTS_FOLDER: string = 'events';

export type SetupReason = 'old_access' | 'not_configured';

export interface ProjectEntry {
	id: string;
	name: string;
}

export interface ListedProject extends ProjectEntry {
	setup: SetupReason | null;
	target: SetupProject;
}

export interface OpenedProject extends ProjectEntry {
	monitoring: Monitoring;
	target: SetupProject;
	live?: LiveFeed | undefined;
}

export interface ProjectReauthorization {
	id: string;
	name: string;
	confirm(): Promise<boolean>;
}

export type OpenResult =
	| { status: 'ready'; project: OpenedProject }
	| { status: 'access_required'; reauthorization: ProjectReauthorization }
	| { status: 'setup_required'; reason: SetupReason; name: string; target: SetupProject }
	| { status: 'folder_missing'; name: string; target: SetupProject }
	| { status: 'not_found' };

export type CollectorUpdateResult =
	| { status: 'applied' }
	| { status: 'access_denied' }
	| { status: 'stale_app' }
	| { status: 'verification_failed' }
	| { status: 'needs_root' };

export interface ProjectCatalog {
	list(): Promise<ListedProject[]>;
	pickRoot(target?: SetupProject | null): Promise<PickRootResult>;
	open(id: string): Promise<OpenResult>;
	updateCollector(id: string): Promise<CollectorUpdateResult>;
	remove(id: string): Promise<void>;
	lastOpened(): Promise<string | null>;
	markOpened(id: string): Promise<void>;
}

interface ProjectRecord extends ProjectEntry {
	handle: unknown;
	hooksVersion: number | null;
	collector: RecordedCollector | null;
	setup?: SetupReason;
}

interface CatalogDependencies {
	picker: FolderPicker;
	storage: Storage;
	collector: string;
	createLiveFeed?: ((grant: FolderGrant) => LiveFeed) | undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isRecordedCollector(value: unknown): value is RecordedCollector {
	return (
		isObject(value) && typeof value.version === 'string' && typeof value.content === 'string'
	);
}

function parseRecord(value: unknown): ProjectRecord | null {
	if (!isObject(value) || !('handle' in value)) return null;
	const { id, name, handle, hooksVersion, collector, setup, ...rest } = value;
	if (typeof id !== 'string' || typeof name !== 'string') return null;
	return {
		...rest,
		id,
		name,
		handle,
		hooksVersion: typeof hooksVersion === 'number' ? hooksVersion : null,
		collector: isRecordedCollector(collector) ? collector : null,
		...(setup === 'old_access' || setup === 'not_configured' ? { setup } : {}),
	};
}

export function createProjectCatalog({
	picker,
	storage,
	collector,
	createLiveFeed,
}: CatalogDependencies): ProjectCatalog {
	const missingIds: Set<string> = new Set<string>();
	const page: RecordedCollector = embeddedCollector(collector);

	async function readStored(): Promise<unknown[]> {
		const stored: unknown = await storage.get(PROJECTS_KEY);
		return Array.isArray(stored) ? (stored as unknown[]) : [];
	}

	function recordsOf(items: readonly unknown[]): ProjectRecord[] {
		return items.flatMap((item: unknown): ProjectRecord[] => {
			const record: ProjectRecord | null = parseRecord(item);
			return record ? [record] : [];
		});
	}

	async function rewrite(
		change: (record: ProjectRecord) => ProjectRecord | null,
		added?: ProjectRecord,
	): Promise<void> {
		const next: unknown[] = (await readStored()).flatMap((item: unknown): unknown[] => {
			const record: ProjectRecord | null = parseRecord(item);
			if (!record) return [item];
			const changed: ProjectRecord | null = change(record);
			return changed ? [changed] : [];
		});
		await storage.set(PROJECTS_KEY, added ? [...next, added] : next);
	}

	const update = (id: string, change: (record: ProjectRecord) => ProjectRecord): Promise<void> =>
		rewrite((record: ProjectRecord) => (record.id === id ? change(record) : record));

	const hasOldAccess = (record: ProjectRecord): boolean =>
		picker.restore(record.handle)?.name.toLowerCase() === SETUP_PATHS.claude;

	const migrate = (record: ProjectRecord): ProjectRecord =>
		hasOldAccess(record)
			? {
					...record,
					handle: null,
					hooksVersion: null,
					collector: null,
					setup: 'old_access',
				}
			: record;

	async function readRecords(): Promise<ProjectRecord[]> {
		const records: ProjectRecord[] = recordsOf(await readStored());
		if (!records.some(hasOldAccess)) return records;
		await rewrite(migrate);
		return records.map(migrate);
	}

	async function findRecord(id: string): Promise<ProjectRecord | undefined> {
		const records: ProjectRecord[] = await readRecords();
		return records.find((record: ProjectRecord) => record.id === id);
	}

	function dataGrant(handle: unknown): FolderGrant | null {
		const grant: FolderGrant | null = picker.restore(handle);
		return grant?.name.toLowerCase() === SETUP_PATHS.folder ? grant : null;
	}

	const targetOf = ({ id, name, handle }: ProjectRecord): SetupProject => ({
		id,
		name,
		folder: dataGrant(handle),
	});

	async function findProject(folder: FolderGrant): Promise<SetupProject | null> {
		for (const record of await readRecords()) {
			const target: SetupProject = targetOf(record);
			if (target.folder && (await target.folder.isSameFolder(folder))) return target;
		}
		return null;
	}

	async function isReplaceable({ id }: SetupProject): Promise<boolean> {
		const record: ProjectRecord | undefined = await findRecord(id);
		if (!record) return false;
		const grant: FolderGrant | null = dataGrant(record.handle);
		if (record.setup || !grant || missingIds.has(id)) return true;
		try {
			return (await grant.hasAccess('read')) && !(await grant.isAvailable());
		} catch (error) {
			if (error instanceof FolderMissingError) return true;
			throw error;
		}
	}

	async function isAppStale(project: SetupProject | null): Promise<boolean> {
		const record: ProjectRecord | undefined = project
			? await findRecord(project.id)
			: undefined;
		return record !== undefined && isNewerThanPage(record, page);
	}

	async function saveProject({ project, name, folder }: SetupRegistration): Promise<void> {
		const known: SetupProject | null = project ?? (await findProject(folder));
		const configured: Omit<ProjectRecord, 'id' | 'name'> = {
			handle: folder.handle,
			hooksVersion: HOOKS_VERSION,
			collector: page,
		};
		const current: ProjectRecord | undefined = known ? await findRecord(known.id) : undefined;
		if (current) {
			await update(current.id, ({ id, name }: ProjectRecord) => ({
				id,
				name,
				...configured,
			}));
			missingIds.delete(current.id);
			return;
		}
		const id: string = known?.id ?? crypto.randomUUID();
		await rewrite((record: ProjectRecord) => record, { id, name, ...configured });
		missingIds.delete(id);
	}

	async function remove(id: string): Promise<void> {
		await rewrite((record: ProjectRecord) => (record.id === id ? null : record));
		missingIds.delete(id);
		if ((await storage.get(LAST_PROJECT_KEY)) === id) {
			await storage.delete(LAST_PROJECT_KEY);
		}
	}

	async function forgetProject(
		{ id }: SetupProject,
		{ historyKept }: { historyKept: boolean },
	): Promise<void> {
		if (!historyKept) return remove(id);
		await update(id, (record: ProjectRecord) => ({
			...record,
			hooksVersion: null,
			collector: null,
			setup: 'not_configured',
		}));
	}

	const setupDependencies: ProjectSetupDependencies = {
		picker,
		collector,
		isAppStale,
		findProject,
		isReplaceable,
		saveProject,
		forgetProject,
	};

	async function reauthorize(grant: FolderGrant, id: string): Promise<boolean> {
		try {
			if (!(await grant.requestAccess('read'))) return false;
		} catch (error) {
			if (error instanceof FolderMissingError) missingIds.add(id);
			throw error;
		}
		missingIds.delete(id);
		return true;
	}

	async function hasHistory(folder: ProjectFolder): Promise<boolean> {
		const entries: DirectoryEntry[] = await folder.list(EVENTS_FOLDER);
		return entries.some(
			({ name, kind }: DirectoryEntry) => kind === 'file' && EVENT_FILE.test(name),
		);
	}

	async function monitoringOf(record: ProjectRecord, folder: ProjectFolder): Promise<Monitoring> {
		if (record.setup === 'not_configured') {
			return { status: 'not_configured', collectorAlert: null };
		}
		const { status, collectorAlert, isRecordBehind } = await inspectMonitoring(
			folder,
			record,
			page,
		);
		if (isRecordBehind) {
			await update(record.id, (current: ProjectRecord) =>
				isNewerThanPage(current, page) ? current : { ...current, collector: page },
			);
		}
		return { status, collectorAlert };
	}

	async function open(id: string): Promise<OpenResult> {
		const record: ProjectRecord | undefined = await findRecord(id);
		if (!record) return { status: 'not_found' };
		const { name }: ProjectRecord = record;
		const target: SetupProject = targetOf(record);
		const unconfigured = (reason: SetupReason): OpenResult => ({
			status: 'setup_required',
			reason,
			name,
			target,
		});
		if (record.setup === 'old_access') return unconfigured('old_access');
		if (record.handle === null) return unconfigured('not_configured');
		const grant: FolderGrant | null = target.folder;
		if (!grant) return { status: 'not_found' };
		const missing: OpenResult = { status: 'folder_missing', name, target };
		try {
			if (!(await grant.hasAccess('read'))) {
				if (missingIds.has(id)) return missing;
				return {
					status: 'access_required',
					reauthorization: { id, name, confirm: () => reauthorize(grant, id) },
				};
			}
		} catch (error) {
			if (error instanceof FolderMissingError) return missing;
			throw error;
		}
		if (!(await grant.isAvailable())) return missing;
		const folder: ProjectFolder = grant.open();
		if (record.setup === 'not_configured' && !(await hasHistory(folder))) {
			return unconfigured('not_configured');
		}
		const monitoring: Monitoring = await monitoringOf(record, folder);
		return {
			status: 'ready',
			project: { id, name, monitoring, target, live: createLiveFeed?.(grant) },
		};
	}

	async function updateCollector(id: string): Promise<CollectorUpdateResult> {
		const record: ProjectRecord | undefined = await findRecord(id);
		if (!record) throw new Error('Projeto não está mais salvo');
		if (isNewerThanPage(record, page)) return { status: 'stale_app' };
		const grant: FolderGrant | null = dataGrant(record.handle);
		if (!grant || record.setup || (record.hooksVersion ?? 0) < HOOKS_VERSION) {
			return { status: 'needs_root' };
		}
		try {
			if (!(await grant.requestAccess('readwrite'))) return { status: 'access_denied' };
			const current: ProjectRecord | undefined = await findRecord(id);
			if (!current || current.setup) return { status: 'needs_root' };
			if (isNewerThanPage(current, page)) return { status: 'stale_app' };
			const folder: ProjectFolder = grant.open();
			await folder.writeText(COLLECTOR_FILE, collector);
			if (!(await holdsText(folder, COLLECTOR_FILE, collector))) {
				return { status: 'verification_failed' };
			}
		} catch (error) {
			if (error instanceof FolderMissingError) missingIds.add(id);
			return { status: 'verification_failed' };
		}
		// A failed write here is repaired on the next open, which compares the file itself.
		await update(id, (current: ProjectRecord) => ({ ...current, collector: page })).catch(
			(): undefined => undefined,
		);
		return { status: 'applied' };
	}

	return {
		async list(): Promise<ListedProject[]> {
			const records: ProjectRecord[] = await readRecords();
			return records.map((record: ProjectRecord): ListedProject => ({
				id: record.id,
				name: record.name,
				setup: record.setup ?? null,
				target: targetOf(record),
			}));
		},

		pickRoot: (target: SetupProject | null = null) =>
			pickProjectRoot(setupDependencies, target),
		open,
		updateCollector,
		remove,

		async lastOpened(): Promise<string | null> {
			const id: unknown = await storage.get(LAST_PROJECT_KEY);
			if (typeof id !== 'string') return null;
			return (await findRecord(id)) ? id : null;
		},

		async markOpened(id: string): Promise<void> {
			if (await findRecord(id)) await storage.set(LAST_PROJECT_KEY, id);
		},
	};
}

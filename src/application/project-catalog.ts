import { FolderMissingError, type FolderGrant, type FolderPicker } from '../ports/folder-picker';
import type { ProjectFolder } from '../ports/project-folder';
import type { Storage } from '../ports/storage';
import { describeProject } from './describe-project';
import { createMonitoringInstaller } from './install/monitoring-installer';
import type { MonitoringInstaller } from './install/types';
import type { LiveFeed } from './live-feed';

export { FolderMissingError };

const PROJECTS_KEY: string = 'projects';
const LAST_PROJECT_KEY: string = 'lastProject';
const CLAUDE_FOLDER: string = '.claude';
const GLOBAL_FOLDER_MARKERS: readonly string[] = ['.credentials.json', 'history.jsonl', 'projects'];

export interface ProjectEntry {
	id: string;
	name: string;
}

export interface OpenedProject {
	id: string;
	name: string;
	agentCount: number;
	installer: MonitoringInstaller;
	live?: LiveFeed | undefined;
}

export type AddResult =
	{ status: 'added'; id: string; agentCount: number } | { status: 'cancelled' };

export interface ProjectSelection {
	add(name: string): Promise<AddResult>;
}

export interface ProjectReauthorization {
	id: string;
	name: string;
	confirm(): Promise<boolean>;
}

type FolderRefusal = { status: 'wrong_folder'; folderName: string } | { status: 'global_folder' };

export type PickResult =
	| { status: 'selected'; selection: ProjectSelection }
	| { status: 'existing'; id: string }
	| { status: 'access_required'; reauthorization: ProjectReauthorization }
	| FolderRefusal
	| { status: 'cancelled' };

export type OpenResult =
	| { status: 'ready'; project: OpenedProject }
	| { status: 'access_required'; reauthorization: ProjectReauthorization }
	| { status: 'folder_missing'; name: string }
	| { status: 'not_found' };

export type RelinkResult =
	| { status: 'selected'; reauthorization: ProjectReauthorization }
	| FolderRefusal
	| { status: 'other_project'; name: string }
	| { status: 'cancelled' };

export interface ProjectCatalog {
	list(): Promise<ProjectEntry[]>;
	pick(): Promise<PickResult>;
	open(id: string): Promise<OpenResult>;
	relink(id: string): Promise<RelinkResult>;
	remove(id: string): Promise<void>;
	lastOpened(): Promise<string | null>;
	markOpened(id: string): Promise<void>;
}

interface ProjectRecord extends ProjectEntry {
	handle: unknown;
}

interface SavedProject {
	record: ProjectRecord;
	grant: FolderGrant;
}

interface CatalogDependencies {
	picker: FolderPicker;
	storage: Storage;
	collector: string;
	createLiveFeed?: ((grant: FolderGrant) => LiveFeed) | undefined;
}

function isProjectRecord(value: unknown): value is ProjectRecord {
	return (
		typeof value === 'object' &&
		value !== null &&
		'id' in value &&
		typeof value.id === 'string' &&
		'name' in value &&
		typeof value.name === 'string' &&
		'handle' in value
	);
}

async function isGlobalFolder(grant: FolderGrant): Promise<boolean> {
	const folder: ProjectFolder = grant.open();
	for (const marker of GLOBAL_FOLDER_MARKERS) {
		if (await folder.exists(marker)) return true;
	}
	return false;
}

function deniedWhenMissing(error: unknown): boolean {
	if (error instanceof FolderMissingError) return false;
	throw error;
}

async function refusalOf(grant: FolderGrant): Promise<FolderRefusal | null> {
	if (grant.name !== CLAUDE_FOLDER) return { status: 'wrong_folder', folderName: grant.name };
	if (await isGlobalFolder(grant)) return { status: 'global_folder' };
	return null;
}

export function createProjectCatalog({
	picker,
	storage,
	collector,
	createLiveFeed,
}: CatalogDependencies): ProjectCatalog {
	const missingIds: Set<string> = new Set<string>();

	async function readRecords(): Promise<ProjectRecord[]> {
		const stored: unknown = await storage.get(PROJECTS_KEY);
		return Array.isArray(stored) ? stored.filter(isProjectRecord) : [];
	}

	async function findRecord(id: string): Promise<ProjectRecord | undefined> {
		const records: ProjectRecord[] = await readRecords();
		return records.find((record: ProjectRecord) => record.id === id);
	}

	async function findSaved(grant: FolderGrant): Promise<SavedProject | null> {
		for (const record of await readRecords()) {
			const saved: FolderGrant | null = picker.restore(record.handle);
			if (saved && (await saved.isSameFolder(grant))) return { record, grant: saved };
		}
		return null;
	}

	async function add(grant: FolderGrant, name: string): Promise<AddResult> {
		if (!(await grant.requestAccess())) return { status: 'cancelled' };
		const { agentCount }: { agentCount: number } = await describeProject(grant.open());
		const id: string = crypto.randomUUID();
		const records: ProjectRecord[] = await readRecords();
		await storage.set(PROJECTS_KEY, [...records, { id, name, handle: grant.handle }]);
		return { status: 'added', id, agentCount };
	}

	async function reauthorize(grant: FolderGrant, id: string): Promise<boolean> {
		try {
			if (!(await grant.requestAccess())) return false;
		} catch (error) {
			if (error instanceof FolderMissingError) missingIds.add(id);
			throw error;
		}
		missingIds.delete(id);
		const records: ProjectRecord[] = await readRecords();
		await storage.set(
			PROJECTS_KEY,
			records.map((record: ProjectRecord): ProjectRecord =>
				record.id === id ? { ...record, handle: grant.handle } : record,
			),
		);
		return true;
	}

	const reauthorizationOf = (
		grant: FolderGrant,
		{ id, name }: ProjectEntry,
	): ProjectReauthorization => ({ id, name, confirm: () => reauthorize(grant, id) });

	return {
		async list(): Promise<ProjectEntry[]> {
			const records: ProjectRecord[] = await readRecords();
			return records.map(({ id, name }: ProjectRecord): ProjectEntry => ({ id, name }));
		},

		async pick(): Promise<PickResult> {
			const grant: FolderGrant | null = await picker.pick();
			if (!grant) return { status: 'cancelled' };
			const refusal: FolderRefusal | null = await refusalOf(grant);
			if (refusal) return refusal;
			const existing: SavedProject | null = await findSaved(grant);
			if (existing) {
				if (await existing.grant.hasAccess().catch(deniedWhenMissing)) {
					return { status: 'existing', id: existing.record.id };
				}
				return {
					status: 'access_required',
					reauthorization: reauthorizationOf(grant, existing.record),
				};
			}
			return {
				status: 'selected',
				selection: { add: (name: string) => add(grant, name) },
			};
		},

		async open(id: string): Promise<OpenResult> {
			const record: ProjectRecord | undefined = await findRecord(id);
			const grant: FolderGrant | null = record ? picker.restore(record.handle) : null;
			if (!record || !grant) return { status: 'not_found' };
			const missing: OpenResult = { status: 'folder_missing', name: record.name };
			try {
				if (!(await grant.hasAccess())) {
					if (missingIds.has(id)) return missing;
					return {
						status: 'access_required',
						reauthorization: reauthorizationOf(grant, record),
					};
				}
			} catch (error) {
				if (error instanceof FolderMissingError) return missing;
				throw error;
			}
			if (!(await grant.isAvailable())) return missing;
			const folder: ProjectFolder = grant.open();
			const { agentCount }: { agentCount: number } = await describeProject(folder);
			return {
				status: 'ready',
				project: {
					id,
					name: record.name,
					agentCount,
					installer: createMonitoringInstaller(folder, collector),
					live: createLiveFeed?.(grant),
				},
			};
		},

		async relink(id: string): Promise<RelinkResult> {
			const grant: FolderGrant | null = await picker.pick();
			if (!grant) return { status: 'cancelled' };
			const refusal: FolderRefusal | null = await refusalOf(grant);
			if (refusal) return refusal;
			const existing: SavedProject | null = await findSaved(grant);
			if (existing && existing.record.id !== id) {
				return { status: 'other_project', name: existing.record.name };
			}
			const record: ProjectRecord | undefined = await findRecord(id);
			if (!record) throw new Error('Projeto não está mais salvo');
			return { status: 'selected', reauthorization: reauthorizationOf(grant, record) };
		},

		async remove(id: string): Promise<void> {
			const records: ProjectRecord[] = await readRecords();
			await storage.set(
				PROJECTS_KEY,
				records.filter((record: ProjectRecord) => record.id !== id),
			);
			if ((await storage.get(LAST_PROJECT_KEY)) === id) {
				await storage.delete(LAST_PROJECT_KEY);
			}
		},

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

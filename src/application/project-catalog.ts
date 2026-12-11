import type { FolderGrant, FolderPicker } from '../ports/folder-picker';
import type { ProjectFolder } from '../ports/project-folder';
import type { Storage } from '../ports/storage';
import { describeProject } from './describe-project';
import { createMonitoringInstaller } from './install/monitoring-installer';
import type { MonitoringInstaller } from './install/types';

const PROJECTS_KEY: string = 'projects';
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

export type PickResult =
	| { status: 'selected'; selection: ProjectSelection }
	| { status: 'existing'; id: string }
	| { status: 'access_required'; reauthorization: ProjectReauthorization }
	| { status: 'wrong_folder'; folderName: string }
	| { status: 'global_folder' }
	| { status: 'cancelled' };

export type OpenResult =
	| { status: 'ready'; project: OpenedProject }
	| { status: 'access_required' }
	| { status: 'not_found' };

export interface ProjectCatalog {
	list(): Promise<ProjectEntry[]>;
	pick(): Promise<PickResult>;
	open(id: string): Promise<OpenResult>;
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

export function createProjectCatalog({
	picker,
	storage,
	collector,
}: CatalogDependencies): ProjectCatalog {
	async function readRecords(): Promise<ProjectRecord[]> {
		const stored: unknown = await storage.get(PROJECTS_KEY);
		return Array.isArray(stored) ? stored.filter(isProjectRecord) : [];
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
		if (!(await grant.requestAccess())) return false;
		const records: ProjectRecord[] = await readRecords();
		await storage.set(
			PROJECTS_KEY,
			records.map((record: ProjectRecord): ProjectRecord =>
				record.id === id ? { ...record, handle: grant.handle } : record,
			),
		);
		return true;
	}

	return {
		async list(): Promise<ProjectEntry[]> {
			const records: ProjectRecord[] = await readRecords();
			return records.map(({ id, name }: ProjectRecord): ProjectEntry => ({ id, name }));
		},

		async pick(): Promise<PickResult> {
			const grant: FolderGrant | null = await picker.pick();
			if (!grant) return { status: 'cancelled' };
			if (grant.name !== CLAUDE_FOLDER) {
				return { status: 'wrong_folder', folderName: grant.name };
			}
			if (await isGlobalFolder(grant)) return { status: 'global_folder' };
			const existing: SavedProject | null = await findSaved(grant);
			if (existing) {
				const { id, name }: ProjectRecord = existing.record;
				if (await existing.grant.hasAccess()) return { status: 'existing', id };
				return {
					status: 'access_required',
					reauthorization: { id, name, confirm: () => reauthorize(grant, id) },
				};
			}
			return {
				status: 'selected',
				selection: { add: (name: string) => add(grant, name) },
			};
		},

		async open(id: string): Promise<OpenResult> {
			const records: ProjectRecord[] = await readRecords();
			const record: ProjectRecord | undefined = records.find(
				(item: ProjectRecord) => item.id === id,
			);
			const grant: FolderGrant | null = record ? picker.restore(record.handle) : null;
			if (!record || !grant) return { status: 'not_found' };
			if (!(await grant.hasAccess())) return { status: 'access_required' };
			const folder: ProjectFolder = grant.open();
			const { agentCount }: { agentCount: number } = await describeProject(folder);
			return {
				status: 'ready',
				project: {
					id,
					name: record.name,
					agentCount,
					installer: createMonitoringInstaller(folder, collector),
				},
			};
		},
	};
}

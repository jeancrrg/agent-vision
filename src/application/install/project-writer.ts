import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';

const WRITABLE_FILES: readonly WritableFile[] = [
	'settings.json',
	'agent-vision/collector.mjs',
	'agent-vision/.gitignore',
	'agent-vision/settings.json.agent-vision.bak',
];

const REMOVABLE_PATHS: readonly RemovablePath[] = [
	'agent-vision',
	'agent-vision/collector.mjs',
	'agent-vision/events',
	'agent-vision/collector-errors.log',
];

export type WritableFile =
	| 'settings.json'
	| 'agent-vision/collector.mjs'
	| 'agent-vision/.gitignore'
	| 'agent-vision/settings.json.agent-vision.bak';
export type RemovablePath =
	| 'agent-vision'
	| 'agent-vision/collector.mjs'
	| 'agent-vision/events'
	| 'agent-vision/collector-errors.log';

export interface ProjectWriter {
	writeText(path: WritableFile, content: string): Promise<void>;
	createEventsDirectory(): Promise<void>;
	remove(path: RemovablePath): Promise<void>;
}

function isWritableFile(path: string): path is WritableFile {
	return WRITABLE_FILES.some((allowed: WritableFile) => allowed === path);
}

export function isRemovablePath(path: string): path is RemovablePath {
	return REMOVABLE_PATHS.some((allowed: RemovablePath) => allowed === path);
}

export function createProjectWriter(folder: ProjectFolder): ProjectWriter {
	return {
		async writeText(path: WritableFile, content: string): Promise<void> {
			if (!isWritableFile(path)) throw new Error(`Escrita não permitida: "${String(path)}"`);
			await folder.writeText(path, content);
		},

		async createEventsDirectory(): Promise<void> {
			await folder.createDirectory('agent-vision/events');
		},

		async remove(path: RemovablePath): Promise<void> {
			if (!isRemovablePath(path)) throw new Error(`Remoção não permitida: "${String(path)}"`);
			if (path === 'agent-vision') {
				const entries: DirectoryEntry[] = await folder.list(path);
				if (entries.length > 0) return;
			}
			await folder.remove(path);
		},
	};
}

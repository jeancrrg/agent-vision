import type { ProjectFolder } from './project-folder';

export class FolderMissingError extends Error {
	override readonly name: string = 'FolderMissingError';
}

export type AccessMode = 'read' | 'readwrite';

export interface FolderPicker {
	pick(): Promise<FolderGrant | null>;
	restore(handle: unknown): FolderGrant | null;
}

export interface FolderGrant {
	readonly name: string;
	readonly handle: unknown;
	isSameFolder(other: FolderGrant): Promise<boolean>;
	hasAccess(mode: AccessMode): Promise<boolean>;
	requestAccess(mode: AccessMode): Promise<boolean>;
	child(name: string): Promise<FolderGrant | null>;
	isAvailable(): Promise<boolean>;
	open(): ProjectFolder;
}

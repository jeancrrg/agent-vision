import type { ProjectFolder } from './project-folder';

export class FolderMissingError extends Error {
	override readonly name: string = 'FolderMissingError';
}

export interface FolderPicker {
	pick(): Promise<FolderGrant | null>;
	restore(handle: unknown): FolderGrant | null;
}

export interface FolderGrant {
	readonly name: string;
	readonly handle: unknown;
	isSameFolder(other: FolderGrant): Promise<boolean>;
	hasAccess(): Promise<boolean>;
	requestAccess(): Promise<boolean>;
	isAvailable(): Promise<boolean>;
	open(): ProjectFolder;
}

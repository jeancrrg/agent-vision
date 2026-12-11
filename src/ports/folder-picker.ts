import type { ProjectFolder } from './project-folder';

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
	open(): ProjectFolder;
}

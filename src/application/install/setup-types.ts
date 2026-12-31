import type { FolderGrant, FolderPicker } from '../../ports/folder-picker';

export interface SetupProject {
	id: string;
	name: string;
	folder: FolderGrant | null;
}

export interface SetupRegistration {
	project: SetupProject | null;
	name: string;
	folder: FolderGrant;
}

export interface ProjectSetupDependencies {
	picker: FolderPicker;
	collector: string;
	isAppStale(project: SetupProject | null): Promise<boolean>;
	isReplaceable(project: SetupProject): Promise<boolean>;
	findProject(folder: FolderGrant): Promise<SetupProject | null>;
	saveProject(registration: SetupRegistration): Promise<void>;
	forgetProject(project: SetupProject, removal: { historyKept: boolean }): Promise<void>;
}

export interface PreviewFile {
	path: string;
	action: 'create' | 'update' | 'delete';
}

export interface SetupPreview {
	kind: 'install' | 'update' | 'remove' | 'nothing_to_do';
	addedLines: string[];
	removedLines: string[];
	files: PreviewFile[];
}

export type SettingsRefusal =
	{ status: 'invalid_settings'; line: number; message: string } | { status: 'invalid_encoding' };

export type ContentRefusal = { status: 'foreign_content'; names: string[] };

export type BackupRefusal = { status: 'backup_exists'; path: string };

export type SetupPlanResult =
	| { status: 'ready'; preview: SetupPreview }
	| SettingsRefusal
	| ContentRefusal
	| BackupRefusal
	| { status: 'other_folder' };

export type ApplyResult =
	| { status: 'applied' }
	| { status: 'access_denied' }
	| { status: 'settings_changed' }
	| { status: 'stale_app' }
	| { status: 'verification_failed'; path: string; backupKept: boolean }
	| { status: 'incomplete'; path: string | null; backupKept: boolean }
	| SettingsRefusal
	| ContentRefusal
	| BackupRefusal
	| { status: 'other_folder' };

export interface ProjectSetup {
	readonly folderName: string;
	readonly project: SetupProject | null;
	planInstall(): Promise<SetupPlanResult>;
	planRemoval(options: { deleteHistory: boolean }): Promise<SetupPlanResult>;
	apply(name: string): Promise<ApplyResult>;
	release(): void;
}

export type PickRootResult =
	| { status: 'selected'; setup: ProjectSetup }
	| { status: 'claude_folder' }
	| { status: 'global_folder' }
	| { status: 'own_folder' }
	| { status: 'cancelled' }
	| ContentRefusal
	| { status: 'other_folder' }
	| { status: 'other_project'; name: string };

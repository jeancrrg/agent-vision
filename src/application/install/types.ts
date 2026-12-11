import type { RemovablePath, WritableFile } from './project-writer';

export type MonitoringStatus = 'not_installed' | 'installed' | 'outdated' | 'problem';

export type MonitoringProblem =
	| { kind: 'invalid_encoding' }
	| { kind: 'invalid_settings'; line: number; message: string }
	| { kind: 'missing_hooks'; hooks: string[] }
	| { kind: 'missing_collector' }
	| { kind: 'unknown_collector' };

export interface MonitoringState {
	status: MonitoringStatus;
	installedVersion: string | null;
	appVersion: string;
	problems: MonitoringProblem[];
}

export interface DiffLine {
	kind: 'context' | 'added' | 'removed';
	text: string;
}

export interface FileChange {
	path: WritableFile | RemovablePath | 'agent-vision/events';
	action: 'create' | 'update' | 'delete';
}

export interface ChangePlan {
	kind: 'install' | 'update' | 'remove';
	settingsBefore: string | null;
	settings: { after: string; diff: DiffLine[] } | null;
	files: FileChange[];
	gitignoreLines: string[];
}

export type PlanResult =
	| { status: 'ready'; plan: ChangePlan }
	| { status: 'invalid_settings'; line: number; message: string }
	| { status: 'invalid_encoding' }
	| { status: 'nothing_to_do' };

export type ApplyResult =
	| { status: 'applied'; state: MonitoringState }
	| { status: 'settings_changed'; result: PlanResult };

export interface MonitoringInstaller {
	describe(): Promise<MonitoringState>;
	planInstall(): Promise<PlanResult>;
	planRemoval(options: { deleteHistory: boolean }): Promise<PlanResult>;
	apply(plan: ChangePlan, options: { gitignoreLines: string[] }): Promise<ApplyResult>;
}

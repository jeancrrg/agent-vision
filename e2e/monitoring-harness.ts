import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../src/adapters/fs-memory/memory-project-folder';
import { createMonitoringInstaller } from '../src/application/install/monitoring-installer';
import type {
	ApplyResult,
	ChangePlan,
	MonitoringInstaller,
	PlanResult,
} from '../src/application/install/types';
import type { DirectoryEntry } from '../src/ports/project-folder';

export const SETTINGS: string = 'settings.json';
export const COLLECTOR: string = 'agent-vision/collector.mjs';
export const BACKUP: string = 'agent-vision/settings.json.agent-vision.bak';
export const GITIGNORE: string = 'agent-vision/.gitignore';

export const HOOK_NAMES: readonly string[] = [
	'SessionStart',
	'UserPromptSubmit',
	'PreToolUse',
	'PostToolUse',
	'SubagentStart',
	'SubagentStop',
	'Stop',
	'SessionEnd',
];

export interface Handler {
	type: string;
	command: string;
	args?: string[];
	timeout?: number;
}

export interface Group {
	matcher?: string;
	hooks: Handler[];
}

export interface Settings {
	hooks?: Record<string, Group[]>;
	[key: string]: unknown;
}

export interface Project {
	folder: MemoryProjectFolder;
	installer: MonitoringInstaller;
}

const BUNDLE: string = fileURLToPath(new URL('../generated/collector.mjs', import.meta.url));
const SETTINGS_FIXTURES: string = fileURLToPath(new URL('../fixtures/settings/', import.meta.url));

export async function readBundle(): Promise<string> {
	return readFile(BUNDLE, 'utf8');
}

export async function loadSettings(name: 'empty' | 'third-party' | 'invalid'): Promise<string> {
	return readFile(`${SETTINGS_FIXTURES}${name}.json`, 'utf8');
}

export async function createProject(files: Record<string, string> = {}): Promise<Project> {
	const folder: MemoryProjectFolder = createMemoryProjectFolder('projeto-sintetico', files);
	return { folder, installer: createMonitoringInstaller(folder, await readBundle()) };
}

export function planOf(result: PlanResult): ChangePlan {
	if (result.status !== 'ready') {
		throw new Error(`prévia não gerada: ${result.status}`);
	}
	return result.plan;
}

export async function install({ installer }: Project): Promise<ApplyResult> {
	const plan: ChangePlan = planOf(await installer.planInstall());
	return installer.apply(plan, { gitignoreLines: plan.gitignoreLines });
}

export async function uninstall(
	{ installer }: Project,
	deleteHistory: boolean,
): Promise<ApplyResult> {
	const plan: ChangePlan = planOf(await installer.planRemoval({ deleteHistory }));
	return installer.apply(plan, { gitignoreLines: [] });
}

export async function snapshot(
	folder: MemoryProjectFolder,
	path: string = '',
): Promise<Record<string, string>> {
	const result: Record<string, string> = {};
	const entries: DirectoryEntry[] = await folder.list(path);
	for (const { name, kind } of entries) {
		const child: string = path === '' ? name : `${path}/${name}`;
		if (kind === 'directory') {
			result[`${child}/`] = '';
			Object.assign(result, await snapshot(folder, child));
		} else {
			result[child] = (await folder.readText(child)) ?? '';
		}
	}
	return result;
}

export async function settingsOf({ folder }: Project): Promise<Settings> {
	return JSON.parse((await folder.readText(SETTINGS)) ?? 'null') as Settings;
}

export function ownHandlers(settings: Settings): Handler[] {
	return Object.values(settings.hooks ?? {})
		.flat()
		.flatMap((group: Group): Handler[] => group.hooks)
		.filter((handler: Handler): boolean =>
			[handler.command, ...(handler.args ?? [])].some((text: string): boolean =>
				text.includes('.claude/agent-vision/collector.mjs'),
			),
		);
}

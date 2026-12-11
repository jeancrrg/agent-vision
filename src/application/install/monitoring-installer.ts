import { COLLECTOR_VERSION } from '../../contract/version';
import { InvalidEncodingError } from '../../domain/utf8-text';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';
import { compareVersions, readCollectorVersion } from './collector-version';
import { isManagedEvent, type HookDefinition } from './hooks';
import { BYTE_ORDER_MARK } from './json-text';
import { diffLines } from './line-diff';
import {
	createProjectWriter,
	isRemovablePath,
	type ProjectWriter,
	type RemovablePath,
	type WritableFile,
} from './project-writer';
import {
	addHooks,
	missingHooks,
	readSettings,
	registeredEntries,
	removeEntries,
	type OwnEntry,
	type SettingsReading,
} from './settings-edit';
import type {
	ApplyResult,
	ChangePlan,
	FileChange,
	MonitoringInstaller,
	MonitoringProblem,
	MonitoringState,
	MonitoringStatus,
	PlanResult,
} from './types';

const SETTINGS: WritableFile = 'settings.json';
const COLLECTOR: WritableFile & RemovablePath = 'agent-vision/collector.mjs';
const GITIGNORE: WritableFile = 'agent-vision/.gitignore';
const BACKUP: WritableFile = 'agent-vision/settings.json.agent-vision.bak';
const EVENTS: RemovablePath = 'agent-vision/events';
const LOG: RemovablePath = 'agent-vision/collector-errors.log';
const IGNORED_LINES: readonly string[] = [
	'events/',
	'collector-errors.log',
	'settings.json.agent-vision.bak',
];

type TextReading = { status: 'ok'; content: string | null } | { status: 'invalid_encoding' };

interface Installed {
	isPresent: boolean;
	version: string | null;
	isNewer: boolean;
}

export function createMonitoringInstaller(
	folder: ProjectFolder,
	collector: string,
): MonitoringInstaller {
	const writer: ProjectWriter = createProjectWriter(folder);

	async function readFile(path: string): Promise<TextReading> {
		try {
			return { status: 'ok', content: await folder.readText(path) };
		} catch (error: unknown) {
			if (error instanceof InvalidEncodingError) return { status: 'invalid_encoding' };
			throw error;
		}
	}

	async function readInstalled(): Promise<Installed> {
		const file: TextReading = await readFile(COLLECTOR);
		const content: string | null = file.status === 'ok' ? file.content : null;
		const version: string | null = readCollectorVersion(content);
		const isNewer: boolean =
			version !== null && compareVersions(version, COLLECTOR_VERSION) > 0;
		const isPresent: boolean = file.status === 'invalid_encoding' || content !== null;
		return { isPresent, version, isNewer };
	}

	const exists = async (path: string): Promise<boolean> => (await folder.stat(path)) !== null;

	async function listOwnFolder(): Promise<string[]> {
		const entries: DirectoryEntry[] = await folder.list('agent-vision');
		return entries.map((entry: DirectoryEntry) => entry.name);
	}

	function missingIgnoredLines(content: string): string[] {
		const present: string[] = content.split('\n').map((line: string) => line.trim());
		return IGNORED_LINES.filter((line: string) => !present.includes(line));
	}

	async function describe(): Promise<MonitoringState> {
		const settings: TextReading = await readFile(SETTINGS);
		const installed: Installed = await readInstalled();
		const state = (
			status: MonitoringStatus,
			problems: MonitoringProblem[] = [],
		): MonitoringState => ({
			status,
			installedVersion: installed.version,
			appVersion: COLLECTOR_VERSION,
			problems,
		});

		if (settings.status === 'invalid_encoding') {
			return state('problem', [{ kind: 'invalid_encoding' }]);
		}
		const reading: SettingsReading = readSettings(settings.content);
		if (reading.status === 'invalid') {
			const { line, message }: { line: number; message: string } = reading;
			return state('problem', [{ kind: 'invalid_settings', line, message }]);
		}
		if (reading.entries.length === 0) return state('not_installed');
		if (
			installed.version !== null &&
			compareVersions(installed.version, COLLECTOR_VERSION) < 0
		) {
			return state('outdated');
		}

		const problems: MonitoringProblem[] = [];
		const missing: HookDefinition[] = missingHooks(reading.entries, installed.isNewer);
		if (missing.length > 0) {
			const hooks: string[] = missing.map((definition: HookDefinition) => definition.name);
			problems.push({ kind: 'missing_hooks', hooks });
		}
		if (!installed.isPresent) problems.push({ kind: 'missing_collector' });
		else if (installed.version === null) problems.push({ kind: 'unknown_collector' });
		return state(problems.length > 0 ? 'problem' : 'installed', problems);
	}

	function mergeHooks(text: string | null, entries: OwnEntry[], isNewer: boolean): string | null {
		const cleaned: string | null =
			isNewer || entries.length === 0
				? text
				: removeEntries(text ?? '', (current: OwnEntry[]) => {
						const kept: OwnEntry[] = registeredEntries(current, false);
						return current.find(
							(entry: OwnEntry) =>
								isManagedEvent(entry.event) && !kept.includes(entry),
						);
					});
		const remaining: SettingsReading = readSettings(cleaned);
		const missing: HookDefinition[] = missingHooks(
			remaining.status === 'ok' ? remaining.entries : [],
			isNewer,
		);
		return missing.length > 0 ? addHooks(cleaned, missing) : cleaned;
	}

	async function settingsChanges(
		before: string | null,
	): Promise<{ backup: FileChange[]; settings: FileChange }> {
		const backup: FileChange[] =
			before === null
				? []
				: [{ path: BACKUP, action: (await exists(BACKUP)) ? 'update' : 'create' }];
		return {
			backup,
			settings: { path: SETTINGS, action: before === null ? 'create' : 'update' },
		};
	}

	async function planInstall(): Promise<PlanResult> {
		const settings: TextReading = await readFile(SETTINGS);
		if (settings.status === 'invalid_encoding') return { status: 'invalid_encoding' };
		const before: string | null = settings.content;
		const reading: SettingsReading = readSettings(before);
		if (reading.status === 'invalid') {
			return { status: 'invalid_settings', line: reading.line, message: reading.message };
		}

		const installed: Installed = await readInstalled();
		const merged: string | null = mergeHooks(before, reading.entries, installed.isNewer);
		const after: string | null = merged === before ? null : merged;
		const changes: { backup: FileChange[]; settings: FileChange } | null =
			after === null ? null : await settingsChanges(before);

		const files: FileChange[] = [...(changes?.backup ?? [])];
		const isOutdated: boolean =
			installed.version === null || compareVersions(installed.version, COLLECTOR_VERSION) < 0;
		if (isOutdated) {
			const action: FileChange['action'] = installed.isPresent ? 'update' : 'create';
			files.push({ path: COLLECTOR, action });
		}
		if (!(await listOwnFolder()).includes('events')) {
			files.push({ path: EVENTS, action: 'create' });
		}

		if (files.length === 0 && !changes) return { status: 'nothing_to_do' };

		const gitignore: TextReading = await readFile(GITIGNORE);
		const gitignoreLines: string[] =
			gitignore.status === 'ok' ? missingIgnoredLines(gitignore.content ?? '') : [];
		if (gitignoreLines.length > 0) {
			const action: FileChange['action'] = (await exists(GITIGNORE)) ? 'update' : 'create';
			files.push({ path: GITIGNORE, action });
		}
		if (changes) files.push(changes.settings);

		return {
			status: 'ready',
			plan: {
				kind: reading.entries.length > 0 ? 'update' : 'install',
				settingsBefore: before,
				settings: after === null ? null : { after, diff: diffLines(before, after) },
				files,
				gitignoreLines,
			},
		};
	}

	async function planRemoval(options: { deleteHistory: boolean }): Promise<PlanResult> {
		const settings: TextReading = await readFile(SETTINGS);
		if (settings.status === 'invalid_encoding') return { status: 'invalid_encoding' };
		const before: string | null = settings.content;
		const reading: SettingsReading = readSettings(before);
		if (reading.status === 'invalid') {
			return { status: 'invalid_settings', line: reading.line, message: reading.message };
		}

		const after: string | null =
			reading.entries.length === 0
				? null
				: removeEntries(before ?? '', (entries: OwnEntry[]) => entries[0]);
		const changes: { backup: FileChange[]; settings: FileChange } | null =
			after === null ? null : await settingsChanges(before);
		const files: FileChange[] = changes ? [...changes.backup, changes.settings] : [];

		const names: string[] = await listOwnFolder();
		const doomed: string[] = [COLLECTOR, ...(options.deleteHistory ? [EVENTS, LOG] : [])];
		const deleted: string[] = [];
		for (const path of doomed) {
			const name: string = path.slice('agent-vision/'.length);
			if (names.includes(name) && isRemovablePath(path)) {
				files.push({ path, action: 'delete' });
				deleted.push(name);
			}
		}

		if (files.length === 0) return { status: 'nothing_to_do' };
		if (!changes && names.every((name: string) => deleted.includes(name))) {
			files.push({ path: 'agent-vision', action: 'delete' });
		}

		return {
			status: 'ready',
			plan: {
				kind: 'remove',
				settingsBefore: before,
				settings: after === null ? null : { after, diff: diffLines(before, after) },
				files,
				gitignoreLines: [],
			},
		};
	}

	function replan(plan: ChangePlan): Promise<PlanResult> {
		if (plan.kind !== 'remove') return planInstall();
		const deleteHistory: boolean = plan.files.some(
			(file: FileChange) => file.path === EVENTS || file.path === LOG,
		);
		return planRemoval({ deleteHistory });
	}

	async function appendIgnoredLines(lines: string[]): Promise<void> {
		const gitignore: TextReading = await readFile(GITIGNORE);
		if (gitignore.status === 'invalid_encoding') return;
		const content: string = gitignore.content ?? '';
		const missing: string[] = missingIgnoredLines(content);
		const added: string[] = missing.filter((line: string) => lines.includes(line));
		if (added.length === 0) return;
		const eol: string = content.includes('\r\n') ? '\r\n' : '\n';
		const separator: string =
			content === '' || content === BYTE_ORDER_MARK || content.endsWith('\n') ? '' : eol;
		await writer.writeText(GITIGNORE, `${content}${separator}${added.join(eol)}${eol}`);
	}

	async function apply(
		plan: ChangePlan,
		options: { gitignoreLines: string[] },
	): Promise<ApplyResult> {
		const isStale = async (): Promise<boolean> => {
			const settings: TextReading = await readFile(SETTINGS);
			return settings.status !== 'ok' || settings.content !== plan.settingsBefore;
		};
		const stale = async (): Promise<ApplyResult> => ({
			status: 'settings_changed',
			result: await replan(plan),
		});

		if (await isStale()) return stale();

		for (const { path, action } of plan.files) {
			if (action === 'delete') {
				if (isRemovablePath(path)) await writer.remove(path);
			} else if (path === BACKUP) {
				if (plan.settingsBefore !== null) {
					await writer.writeText(BACKUP, plan.settingsBefore);
				}
			} else if (path === COLLECTOR) {
				if (!(await readInstalled()).isNewer) {
					await writer.writeText(COLLECTOR, collector);
				}
			} else if (path === EVENTS) {
				await writer.createEventsDirectory();
			} else if (path === GITIGNORE) {
				await appendIgnoredLines(options.gitignoreLines);
			} else if (path === SETTINGS && plan.settings) {
				if (await isStale()) return stale();
				await writer.writeText(SETTINGS, plan.settings.after);
			}
		}

		return { status: 'applied', state: await describe() };
	}

	return { describe, planInstall, planRemoval, apply };
}

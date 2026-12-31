import { decodeUtf8, InvalidEncodingError } from '../../domain/utf8-text';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';
import {
	encode,
	foreignNames,
	GITIGNORE_CONTENT,
	hasSameBytes,
	inspectRoot,
	readSnapshot,
	SETUP_PATHS,
	type RootInspection,
	type Snapshot,
} from './folder-state';
import { isManagedEvent, PROJECT_HOOKS, type HookDefinition } from './hooks';
import {
	addDenyRule,
	addHooks,
	missingHooks,
	readSettings,
	registeredEntries,
	removeDenyRule,
	removeEntries,
	settingsFragment,
	type OwnEntry,
	type SettingsReading,
} from './settings-edit';
import type {
	BackupRefusal,
	ContentRefusal,
	PreviewFile,
	SettingsRefusal,
	SetupPreview,
} from './setup-types';

export const EVENT_FILE: RegExp = /^[A-Za-z0-9_-]{1,128}\.jsonl$/;

const REMOVAL_BLOCKERS: readonly string[] = ['.gitignore', 'settings.local.json.bak'];
const REMOVAL_CASE_BLOCKERS: readonly string[] = [
	'collector.mjs',
	'collector-errors.log',
	'events',
];

export interface SettingsChange {
	before: string | null;
	after: string;
}

export interface SetupPlan {
	removal: { deleteHistory: boolean } | null;
	snapshot: Snapshot;
	settings: SettingsChange | null;
	preview: SetupPreview;
}

export type PlanOutcome =
	{ status: 'ready'; plan: SetupPlan } | SettingsRefusal | ContentRefusal | BackupRefusal;

type ParsedSettings =
	| {
			status: 'ok';
			text: string | null;
			entries: OwnEntry[];
			hasDenyRule: boolean;
	  }
	| SettingsRefusal;

export function parseSettings(bytes: Uint8Array | null): ParsedSettings {
	let text: string | null;
	try {
		text = bytes === null ? null : decodeUtf8(bytes, SETUP_PATHS.settings);
	} catch (error: unknown) {
		if (error instanceof InvalidEncodingError) return { status: 'invalid_encoding' };
		throw error;
	}
	const reading: SettingsReading = readSettings(PROJECT_HOOKS, text);
	if (reading.status === 'invalid') {
		return { status: 'invalid_settings', line: reading.line, message: reading.message };
	}
	const { entries, hasDenyRule }: { entries: OwnEntry[]; hasDenyRule: boolean } = reading;
	return { status: 'ok', text, entries, hasDenyRule };
}

export async function hasOtherBackup(
	folder: ProjectFolder,
	settings: Uint8Array | null,
): Promise<boolean> {
	const backup: Uint8Array | null = await folder.readBytes(SETUP_PATHS.backup, 0);
	return backup !== null && !hasSameBytes(backup, settings);
}

function blocksRemoval(name: string): boolean {
	const lower: string = name.toLowerCase();
	return (
		REMOVAL_BLOCKERS.includes(lower) ||
		(name !== lower && REMOVAL_CASE_BLOCKERS.includes(lower))
	);
}

export function blockingNames(inspection: RootInspection, isRemoval: boolean): string[] {
	const foreign: string[] = isRemoval
		? inspection.foreign.filter(blocksRemoval)
		: inspection.foreign;
	return [...inspection.conflicts, ...foreign];
}

function fragmentLines(fragment: Record<string, unknown>): string[] {
	return Object.keys(fragment).length === 0
		? []
		: JSON.stringify(fragment, null, '\t').split('\n');
}

function removedLinesOf(entries: OwnEntry[], withDenyRule: boolean): string[] {
	const events: Map<string, unknown[]> = new Map<string, unknown[]>();
	for (const { event, matcher, handler } of entries) {
		const group: unknown = { ...(matcher === undefined ? {} : { matcher }), hooks: [handler] };
		events.set(event, [...(events.get(event) ?? []), group]);
	}
	return fragmentLines({
		...(events.size > 0 ? { hooks: Object.fromEntries(events) } : {}),
		...settingsFragment(PROJECT_HOOKS, [], withDenyRule),
	});
}

function writtenFile(path: string, previous: Uint8Array | null): PreviewFile {
	return { path, action: previous === null ? 'create' : 'update' };
}

function staleEntry(entries: OwnEntry[]): OwnEntry | undefined {
	const kept: OwnEntry[] = registeredEntries(PROJECT_HOOKS, entries);
	return entries.find(
		(entry: OwnEntry) => isManagedEvent(PROJECT_HOOKS, entry.event) && !kept.includes(entry),
	);
}

export async function planInstallation(
	folder: ProjectFolder,
	collector: string,
): Promise<PlanOutcome> {
	const names: string[] = blockingNames(await inspectRoot(folder), false);
	if (names.length > 0) return { status: 'foreign_content', names };
	const snapshot: Snapshot = await readSnapshot(folder);
	const parsed: ParsedSettings = parseSettings(snapshot.settings);
	if (parsed.status !== 'ok') return parsed;

	const before: string | null = parsed.text;
	const kept: OwnEntry[] = registeredEntries(PROJECT_HOOKS, parsed.entries);
	const stale: OwnEntry[] = parsed.entries.filter(
		(entry: OwnEntry) => isManagedEvent(PROJECT_HOOKS, entry.event) && !kept.includes(entry),
	);
	const missing: HookDefinition[] = missingHooks(PROJECT_HOOKS, parsed.entries);
	const cleaned: string | null =
		before === null || stale.length === 0
			? before
			: removeEntries(PROJECT_HOOKS, before, staleEntry);
	const after: string = addDenyRule(PROJECT_HOOKS, addHooks(PROJECT_HOOKS, cleaned, missing));
	const settings: SettingsChange | null = after === before ? null : { before, after };
	if (settings && (await hasOtherBackup(folder, snapshot.settings))) {
		return { status: 'backup_exists', path: SETUP_PATHS.backup };
	}

	const files: PreviewFile[] = [];
	if (!hasSameBytes(snapshot.gitignore, encode(GITIGNORE_CONTENT))) {
		files.push(writtenFile(SETUP_PATHS.gitignore, snapshot.gitignore));
	}
	if (!hasSameBytes(snapshot.collector, encode(collector))) {
		files.push(writtenFile(SETUP_PATHS.collector, snapshot.collector));
	}
	if (settings) files.push(writtenFile(SETUP_PATHS.settings, snapshot.settings));
	const isPresent: boolean = parsed.entries.length > 0 || snapshot.collector !== null;

	return {
		status: 'ready',
		plan: {
			removal: null,
			snapshot,
			settings,
			preview: {
				kind: files.length === 0 ? 'nothing_to_do' : isPresent ? 'update' : 'install',
				addedLines: settings
					? fragmentLines(settingsFragment(PROJECT_HOOKS, missing, !parsed.hasDenyRule))
					: [],
				removedLines: removedLinesOf(stale, false),
				files,
			},
		},
	};
}

async function removedFiles(folder: ProjectFolder, deleteHistory: boolean): Promise<PreviewFile[]> {
	const entries: DirectoryEntry[] = await folder.list(SETUP_PATHS.folder);
	const foreign: string[] = foreignNames(entries);
	const paths: string[] = [];
	const addOwn = (path: string): void => {
		const name: string = path.slice(SETUP_PATHS.folder.length + 1);
		if (
			entries.some((entry: DirectoryEntry) => entry.name === name) &&
			!foreign.includes(name)
		) {
			paths.push(path);
		}
	};

	addOwn(SETUP_PATHS.collector);
	addOwn(SETUP_PATHS.backup);
	if (deleteHistory) {
		const events: DirectoryEntry[] = await folder.list(SETUP_PATHS.events);
		const isKept = ({ name, kind }: DirectoryEntry): boolean =>
			kind !== 'file' || !EVENT_FILE.test(name);
		if (events.length === 0 || !events.every(isKept)) addOwn(SETUP_PATHS.events);
		addOwn(SETUP_PATHS.log);
		const isEmptied: boolean = foreign.length === 0 && !events.some(isKept);
		if (isEmptied) addOwn(SETUP_PATHS.gitignore);
		const isPresent: boolean = (await folder.entryKind(SETUP_PATHS.folder)) !== null;
		if (isPresent && isEmptied) {
			paths.push(SETUP_PATHS.folder);
		}
	}
	return paths.map((path: string): PreviewFile => ({ path, action: 'delete' }));
}

export async function planUninstall(
	folder: ProjectFolder,
	options: { deleteHistory: boolean },
): Promise<PlanOutcome> {
	const names: string[] = blockingNames(await inspectRoot(folder), true);
	if (names.length > 0) return { status: 'foreign_content', names };
	const snapshot: Snapshot = await readSnapshot(folder);
	const parsed: ParsedSettings = parseSettings(snapshot.settings);
	if (parsed.status !== 'ok') return parsed;
	if (await hasOtherBackup(folder, snapshot.settings)) {
		return { status: 'backup_exists', path: SETUP_PATHS.backup };
	}

	const before: string | null = parsed.text;
	const hasOwn: boolean = parsed.entries.length > 0 || parsed.hasDenyRule;
	const settings: SettingsChange | null =
		before !== null && hasOwn
			? {
					before,
					after: removeDenyRule(
						PROJECT_HOOKS,
						removeEntries(PROJECT_HOOKS, before, (entries: OwnEntry[]) => entries[0]),
					),
				}
			: null;

	const files: PreviewFile[] = [
		...(settings ? [writtenFile(SETUP_PATHS.settings, snapshot.settings)] : []),
		...(await removedFiles(folder, options.deleteHistory)),
	];
	const isIgnoreNeeded: boolean =
		!options.deleteHistory &&
		files.length > 0 &&
		!hasSameBytes(snapshot.gitignore, encode(GITIGNORE_CONTENT));
	if (isIgnoreNeeded) files.unshift(writtenFile(SETUP_PATHS.gitignore, snapshot.gitignore));

	return {
		status: 'ready',
		plan: {
			removal: { deleteHistory: options.deleteHistory },
			snapshot,
			settings,
			preview: {
				kind: files.length === 0 ? 'nothing_to_do' : 'remove',
				addedLines: [],
				removedLines: removedLinesOf(parsed.entries, parsed.hasDenyRule),
				files,
			},
		},
	};
}

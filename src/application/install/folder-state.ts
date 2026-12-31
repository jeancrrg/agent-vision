import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';

export const SETUP_PATHS: Readonly<
	Record<
		'claude' | 'settings' | 'folder' | 'gitignore' | 'collector' | 'backup' | 'events' | 'log',
		string
	>
> = {
	claude: '.claude',
	settings: '.claude/settings.local.json',
	folder: 'agent-vision',
	gitignore: 'agent-vision/.gitignore',
	collector: 'agent-vision/collector.mjs',
	backup: 'agent-vision/settings.local.json.bak',
	events: 'agent-vision/events',
	log: 'agent-vision/collector-errors.log',
};

export const GITIGNORE_CONTENT: string = '*\n';

const OWN_ENTRIES: ReadonlyMap<string, DirectoryEntry['kind']> = new Map<
	string,
	DirectoryEntry['kind']
>([
	['.gitignore', 'file'],
	['collector.mjs', 'file'],
	['events', 'directory'],
	['collector-errors.log', 'file'],
	['settings.local.json.bak', 'file'],
]);

export interface RootInspection {
	conflicts: string[];
	foreign: string[];
	hasFolder: boolean;
}

export type CollectorFolderState =
	| { status: 'foreign_content'; names: string[] }
	| { status: 'current' }
	| { status: 'different' }
	| { status: 'missing_collector' };

export interface Snapshot {
	settings: Uint8Array | null;
	collector: Uint8Array | null;
	gitignore: Uint8Array | null;
}

export function foreignNames(entries: DirectoryEntry[]): string[] {
	return entries
		.filter((entry: DirectoryEntry) => OWN_ENTRIES.get(entry.name) !== entry.kind)
		.map((entry: DirectoryEntry) => entry.name);
}

export function hasSameBytes(left: Uint8Array | null, right: Uint8Array | null): boolean {
	if (left === null || right === null) return left === right;
	return (
		left.length === right.length && left.every((byte: number, i: number) => byte === right[i])
	);
}

export const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

export async function holdsText(
	folder: ProjectFolder,
	path: string,
	text: string,
): Promise<boolean> {
	return hasSameBytes(await folder.readBytes(path, 0), encode(text));
}

async function inspectEntry(
	folder: ProjectFolder,
	parent: string,
	name: string,
	kind: DirectoryEntry['kind'],
): Promise<{ isPresent: boolean; conflicts: string[] }> {
	const matches: DirectoryEntry[] = (await folder.list(parent)).filter(
		(entry: DirectoryEntry) => entry.name.toLowerCase() === name,
	);
	const conflicts: string[] = matches
		.filter((entry: DirectoryEntry) => entry.name !== name || entry.kind !== kind)
		.map((entry: DirectoryEntry) => (parent === '' ? entry.name : `${parent}/${entry.name}`));
	return { isPresent: matches.length > 0 && conflicts.length === 0, conflicts };
}

export async function inspectRoot(folder: ProjectFolder): Promise<RootInspection> {
	const claude: { isPresent: boolean; conflicts: string[] } = await inspectEntry(
		folder,
		'',
		SETUP_PATHS.claude,
		'directory',
	);
	const settings: string[] = claude.isPresent
		? (await inspectEntry(folder, SETUP_PATHS.claude, 'settings.local.json', 'file')).conflicts
		: [];
	const own: { isPresent: boolean; conflicts: string[] } = await inspectEntry(
		folder,
		'',
		SETUP_PATHS.folder,
		'directory',
	);
	return {
		conflicts: [...claude.conflicts, ...settings, ...own.conflicts],
		foreign: own.isPresent ? foreignNames(await folder.list(SETUP_PATHS.folder)) : [],
		hasFolder: own.isPresent,
	};
}

export async function classifyCollectorFolder(
	folder: ProjectFolder,
	collector: string,
): Promise<CollectorFolderState> {
	const names: string[] = foreignNames(await folder.list(''));
	if (names.length > 0) return { status: 'foreign_content', names };
	const content: Uint8Array | null = await folder.readBytes('collector.mjs', 0);
	if (content === null) return { status: 'missing_collector' };
	return { status: hasSameBytes(content, encode(collector)) ? 'current' : 'different' };
}

export async function readSnapshot(folder: ProjectFolder): Promise<Snapshot> {
	return {
		settings: await folder.readBytes(SETUP_PATHS.settings, 0),
		collector: await folder.readBytes(SETUP_PATHS.collector, 0),
		gitignore: await folder.readBytes(SETUP_PATHS.gitignore, 0),
	};
}

export function isSameSnapshot(left: Snapshot, right: Snapshot): boolean {
	return (
		hasSameBytes(left.settings, right.settings) &&
		hasSameBytes(left.collector, right.collector) &&
		hasSameBytes(left.gitignore, right.gitignore)
	);
}

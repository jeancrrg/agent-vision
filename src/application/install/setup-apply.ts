import { decodeUtf8, InvalidEncodingError } from '../../domain/utf8-text';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';
import {
	encode,
	GITIGNORE_CONTENT,
	hasSameBytes,
	holdsText,
	inspectRoot,
	isSameSnapshot,
	readSnapshot,
	SETUP_PATHS,
	type Snapshot,
} from './folder-state';
import {
	blockingNames,
	EVENT_FILE,
	hasOtherBackup,
	parseSettings,
	type SetupPlan,
} from './setup-plan';
import type { ApplyResult } from './setup-types';

type Failure = Exclude<ApplyResult, { status: 'applied' }>;

interface Writer {
	path: string;
	ownsBackup: boolean;
	reusesBackup: boolean;
	folder: ProjectFolder;
	plan: SetupPlan;
}

const unverified = (path: string, backupKept: boolean = false): Failure => ({
	status: 'verification_failed',
	path,
	backupKept,
});

function textOf(bytes: Uint8Array, path: string): string | undefined {
	try {
		return decodeUtf8(bytes, path);
	} catch (error: unknown) {
		if (error instanceof InvalidEncodingError) return undefined;
		throw error;
	}
}

async function putOwnFile(
	writer: Writer,
	path: string,
	previous: Uint8Array | null,
	content: string,
): Promise<Failure | null> {
	if (hasSameBytes(previous, encode(content))) {
		return (await holdsText(writer.folder, path, content)) ? null : unverified(path);
	}
	writer.path = path;
	const expected: string | null | undefined = previous === null ? null : textOf(previous, path);
	if (expected === undefined) await writer.folder.writeText(path, content);
	else if (!(await writer.folder.replaceText(path, expected, content))) {
		return { status: 'settings_changed' };
	}
	return (await holdsText(writer.folder, path, content)) ? null : unverified(path);
}

async function removeFile(writer: Writer, path: string): Promise<Failure | null> {
	if ((await writer.folder.entryKind(path)) !== 'file') return null;
	writer.path = path;
	await writer.folder.remove(path);
	return (await writer.folder.entryKind(path)) === null ? null : unverified(path);
}

async function removeEmptyFolder(writer: Writer, path: string): Promise<Failure | null> {
	if ((await writer.folder.entryKind(path)) !== 'directory') return null;
	if ((await writer.folder.list(path)).length > 0) return null;
	writer.path = path;
	await writer.folder.remove(path);
	return (await writer.folder.entryKind(path)) === null ? null : unverified(path);
}

async function discardBackup(writer: Writer): Promise<void> {
	writer.path = SETUP_PATHS.backup;
	await writer.folder.remove(SETUP_PATHS.backup);
	writer.ownsBackup = false;
}

async function createBackup(writer: Writer, content: string): Promise<Failure | null> {
	const path: string = SETUP_PATHS.backup;
	writer.path = path;
	if (await holdsText(writer.folder, path, content)) {
		writer.reusesBackup = true;
		return null;
	}
	if ((await writer.folder.entryKind(path)) !== null) return { status: 'backup_exists', path };
	writer.ownsBackup = true;
	await writer.folder.writeText(path, content);
	if (await holdsText(writer.folder, path, content)) return null;
	await discardBackup(writer);
	return unverified(path);
}

async function writeSettings(writer: Writer, collector: string | null): Promise<Failure | null> {
	const { settings }: SetupPlan = writer.plan;
	const isCollectorReady = async (): Promise<boolean> =>
		collector === null || holdsText(writer.folder, SETUP_PATHS.collector, collector);
	if (!settings) {
		return (await isCollectorReady()) ? null : unverified(SETUP_PATHS.collector);
	}

	const { before, after }: { before: string | null; after: string } = settings;
	if (before !== null) {
		const failure: Failure | null = await createBackup(writer, before);
		if (failure) return failure;
	}
	if (!(await isCollectorReady())) {
		if (writer.ownsBackup) await discardBackup(writer);
		return unverified(SETUP_PATHS.collector);
	}
	writer.path = SETUP_PATHS.settings;
	if (!(await writer.folder.replaceText(SETUP_PATHS.settings, before, after))) {
		if (writer.ownsBackup) await discardBackup(writer);
		return { status: 'settings_changed' };
	}
	if (!(await holdsText(writer.folder, SETUP_PATHS.settings, after))) {
		return unverified(SETUP_PATHS.settings, writer.ownsBackup || writer.reusesBackup);
	}
	if (writer.ownsBackup || writer.reusesBackup) await discardBackup(writer);
	return null;
}

async function install(writer: Writer, collector: string): Promise<Failure | null> {
	const { snapshot }: SetupPlan = writer.plan;
	return (
		(await putOwnFile(writer, SETUP_PATHS.gitignore, snapshot.gitignore, GITIGNORE_CONTENT)) ??
		(await putOwnFile(writer, SETUP_PATHS.collector, snapshot.collector, collector)) ??
		(await writeSettings(writer, collector))
	);
}

async function removeUnneededIgnore(writer: Writer): Promise<Failure | null> {
	const entries: DirectoryEntry[] = await writer.folder.list(SETUP_PATHS.folder);
	if (entries.some(({ name }: DirectoryEntry) => name !== '.gitignore')) return null;
	return removeFile(writer, SETUP_PATHS.gitignore);
}

async function removeHistory(writer: Writer): Promise<Failure | null> {
	const events: DirectoryEntry[] = await writer.folder.list(SETUP_PATHS.events);
	for (const { name, kind } of events) {
		if (kind !== 'file' || !EVENT_FILE.test(name)) continue;
		const failure: Failure | null = await removeFile(writer, `${SETUP_PATHS.events}/${name}`);
		if (failure) return failure;
	}
	return (
		(await removeEmptyFolder(writer, SETUP_PATHS.events)) ??
		(await removeFile(writer, SETUP_PATHS.log)) ??
		(await removeUnneededIgnore(writer)) ??
		(await removeEmptyFolder(writer, SETUP_PATHS.folder))
	);
}

async function uninstall(writer: Writer, deleteHistory: boolean): Promise<Failure | null> {
	const { snapshot, settings, preview }: SetupPlan = writer.plan;
	if (preview.files.length === 0) return null;
	if (settings || !deleteHistory) {
		const failure: Failure | null = await putOwnFile(
			writer,
			SETUP_PATHS.gitignore,
			snapshot.gitignore,
			GITIGNORE_CONTENT,
		);
		if (failure) return failure;
	}
	return (
		(await writeSettings(writer, null)) ??
		(await removeFile(writer, SETUP_PATHS.collector)) ??
		(await removeFile(writer, SETUP_PATHS.backup)) ??
		(deleteHistory ? await removeHistory(writer) : null)
	);
}

async function keepsBackup(writer: Writer): Promise<boolean> {
	const before: string | null = writer.plan.settings?.before ?? null;
	if ((!writer.ownsBackup && !writer.reusesBackup) || before === null) return false;
	try {
		if (!(await holdsText(writer.folder, SETUP_PATHS.settings, before))) return true;
		if (writer.ownsBackup) await writer.folder.remove(SETUP_PATHS.backup);
		return false;
	} catch {
		return true;
	}
}

async function findRefusal(writer: Writer): Promise<Failure | null> {
	const names: string[] = blockingNames(
		await inspectRoot(writer.folder),
		writer.plan.removal !== null,
	);
	if (names.length > 0) return { status: 'foreign_content', names };
	const current: Snapshot = await readSnapshot(writer.folder);
	const parsed: ReturnType<typeof parseSettings> = parseSettings(current.settings);
	if (parsed.status !== 'ok') return parsed;
	if (!isSameSnapshot(current, writer.plan.snapshot)) return { status: 'settings_changed' };
	const { removal, settings }: SetupPlan = writer.plan;
	if ((removal || settings) && (await hasOtherBackup(writer.folder, current.settings))) {
		return { status: 'backup_exists', path: SETUP_PATHS.backup };
	}
	return null;
}

export async function applyPlan(
	folder: ProjectFolder,
	plan: SetupPlan,
	collector: string,
): Promise<ApplyResult> {
	const writer: Writer = {
		path: SETUP_PATHS.settings,
		ownsBackup: false,
		reusesBackup: false,
		folder,
		plan,
	};
	try {
		const failure: Failure | null =
			(await findRefusal(writer)) ??
			(plan.removal
				? await uninstall(writer, plan.removal.deleteHistory)
				: await install(writer, collector));
		return failure ?? { status: 'applied' };
	} catch {
		const path: string = writer.path;
		return { status: 'incomplete', path, backupKept: await keepsBackup(writer) };
	}
}

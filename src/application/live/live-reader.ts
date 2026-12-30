import type { AgentVisionEvent } from '../../contract/event';
import { readEventLines, type EventLines } from '../../domain/event-lines';
import { assertFolderPath } from '../../domain/folder-path';
import { projectSession } from '../../domain/project-session';
import {
	dayCut,
	DEFAULT_SESSION_LIMITS,
	selectableSessions,
	type Session,
	type SessionLimits,
} from '../../domain/session';
import type { LiveSnapshot } from '../../ports/live-feed';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';

export interface PollOptions {
	full: boolean;
}

export interface LiveReader {
	poll(now: Date, options: PollOptions): Promise<LiveSnapshot>;
}

interface FileState {
	offset: number;
	rest: Uint8Array;
	ids: Set<string>;
	events: AgentVisionEvent[];
	session: Session | null;
}

const EVENTS_FOLDER: string = 'events';
const EVENTS_SUFFIX: string = '.jsonl';
const FILE_LIMIT_BYTES: number = 32 * 1024 * 1024;
const TOTAL_LIMIT_BYTES: number = 64 * 1024 * 1024;
const FILE_LIMIT: number = 500;

function emptyState(): FileState {
	return { offset: 0, rest: new Uint8Array(), ids: new Set<string>(), events: [], session: null };
}

function concat(first: Uint8Array, second: Uint8Array): Uint8Array {
	const joined: Uint8Array = new Uint8Array(first.length + second.length);
	joined.set(first, 0);
	joined.set(second, first.length);
	return joined;
}

export function createLiveReader(
	folder: ProjectFolder,
	limits: SessionLimits = DEFAULT_SESSION_LIMITS,
): LiveReader {
	const states: Map<string, FileState> = new Map<string, FileState>();
	const stats: Map<string, FileStat> = new Map<string, FileStat>();

	async function listEventFiles(): Promise<string[]> {
		const entries: DirectoryEntry[] = await folder.list(EVENTS_FOLDER);
		const paths: string[] = [];
		for (const entry of entries) {
			if (entry.kind !== 'file' || !entry.name.endsWith(EVENTS_SUFFIX)) continue;
			try {
				paths.push(assertFolderPath(`${EVENTS_FOLDER}/${entry.name}`));
			} catch {
				continue;
			}
		}
		return paths;
	}

	function forget(path: string): void {
		states.delete(path);
		stats.delete(path);
	}

	async function updateStat(path: string, full: boolean): Promise<void> {
		const session: Session | null | undefined = states.get(path)?.session;
		if (!full && session && session.status !== 'active') return;
		const stat: FileStat | null = await folder.stat(path);
		if (stat === null) forget(path);
		else stats.set(path, stat);
	}

	function withinLimits(
		paths: readonly string[],
		cut: number,
	): { read: string[]; skipped: number } {
		const recent: [string, FileStat][] = paths
			.flatMap((path: string): [string, FileStat][] => {
				const stat: FileStat | undefined = stats.get(path);
				return stat && stat.lastModified >= cut ? [[path, stat]] : [];
			})
			.sort(
				([, first]: [string, FileStat], [, second]: [string, FileStat]): number =>
					second.lastModified - first.lastModified,
			);
		const read: string[] = [];
		let total: number = 0;
		for (const [path, { size }] of recent) {
			if (read.length >= FILE_LIMIT) break;
			if (size > FILE_LIMIT_BYTES || total + size > TOTAL_LIMIT_BYTES) continue;
			total += size;
			read.push(path);
		}
		return { read, skipped: recent.length - read.length };
	}

	async function refresh(path: string, now: Date): Promise<void> {
		const stat: FileStat | undefined = stats.get(path);
		if (!stat) return;
		const known: FileState | undefined = states.get(path);
		const state: FileState =
			known === undefined || stat.size < known.offset ? emptyState() : known;
		states.set(path, state);

		let changed: boolean = false;
		if (stat.size > state.offset) {
			const fresh: Uint8Array | null = await folder.readBytes(path, state.offset);
			if (fresh === null) {
				forget(path);
				return;
			}
			const lines: EventLines = readEventLines(concat(state.rest, fresh));
			state.offset += fresh.length;
			state.rest = lines.rest;
			for (const event of lines.events) {
				if (state.ids.has(event.id)) continue;
				state.ids.add(event.id);
				state.events.push(event);
			}
			changed = fresh.length > 0;
		}
		if (changed || state.session?.status === 'active') {
			state.session = projectSession(state.events, now, limits);
		}
	}

	return {
		async poll(now: Date, { full }: PollOptions): Promise<LiveSnapshot> {
			const paths: string[] = await listEventFiles();
			const present: Set<string> = new Set<string>(paths);
			for (const path of [...stats.keys()]) {
				if (!present.has(path)) forget(path);
			}
			for (const path of paths) {
				await updateStat(path, full);
			}
			const { read, skipped }: { read: string[]; skipped: number } = withinLimits(
				paths,
				dayCut(now),
			);
			const kept: Set<string> = new Set<string>(read);
			for (const path of [...states.keys()]) {
				if (!kept.has(path)) states.delete(path);
			}
			for (const path of read) {
				await refresh(path, now);
			}
			const sessions: Session[] = [];
			for (const path of paths) {
				const session: Session | null | undefined = states.get(path)?.session;
				if (session) sessions.push(session);
			}
			return { sessions: selectableSessions(sessions, now), skippedFiles: skipped };
		},
	};
}

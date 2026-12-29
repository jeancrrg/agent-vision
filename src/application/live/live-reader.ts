import type { AgentVisionEvent } from '../../contract/event';
import { readEventLines, type EventLines } from '../../domain/event-lines';
import { assertFolderPath } from '../../domain/folder-path';
import { projectSession } from '../../domain/project-session';
import { DEFAULT_SESSION_LIMITS, type Session, type SessionLimits } from '../../domain/session';
import type { LiveSnapshot } from '../../ports/live-feed';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';
import { createTeamNames, type TeamNames } from './team-names';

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

const EVENTS_FOLDER: string = 'agent-vision/events';
const EVENTS_SUFFIX: string = '.jsonl';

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
	const teamNames: TeamNames = createTeamNames(folder);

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

	async function refresh(path: string, now: Date, full: boolean): Promise<void> {
		const known: FileState | undefined = states.get(path);
		if (!full && known?.session && known.session.status !== 'active') return;
		const stat: FileStat | null = await folder.stat(path);
		if (stat === null) {
			states.delete(path);
			return;
		}
		if (known === undefined && stat.lastModified < now.getTime() - limits.inactiveMs) {
			return;
		}
		const state: FileState =
			known === undefined || stat.size < known.offset ? emptyState() : known;
		states.set(path, state);

		let changed: boolean = false;
		if (stat.size > state.offset) {
			const fresh: Uint8Array | null = await folder.readBytes(path, state.offset);
			if (fresh === null) {
				states.delete(path);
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
			for (const path of [...states.keys()]) {
				if (!present.has(path)) states.delete(path);
			}
			for (const path of paths) {
				await refresh(path, now, full);
			}
			const sessions: Session[] = [];
			for (const path of paths) {
				const session: Session | null | undefined = states.get(path)?.session;
				if (session) sessions.push(session);
			}
			return { team: await teamNames.read(), sessions };
		},
	};
}

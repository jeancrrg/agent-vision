import { describe, expect, it, vi, type Mock, type MockInstance } from 'vitest';
import { createMemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import type { MemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import { dayCut, type Session, type SessionLimits } from '../../domain/session';
import type { LiveSnapshot } from '../../ports/live-feed';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';
import { createLiveReader, type LiveReader } from './live-reader';

const ORIGIN: number = Date.parse('2026-01-01T10:00:00.000Z');
const MINUTE: number = 60 * 1000;
const EVENTS_FILE: string = 'events/session-1.jsonl';

interface Setup {
	folder: MemoryProjectFolder;
	reader: LiveReader;
	setFileTime: (value: number) => void;
}

function at(minute: number): Date {
	return new Date(ORIGIN + minute * MINUTE);
}

function eventId(order: number): string {
	return `01ARZ3NDEKTSV4RRFFQ69G${String(order).padStart(4, '0')}`;
}

function line(order: number, minute: number, session: string, fields: object): string {
	return `${JSON.stringify({
		v: 1,
		id: eventId(order),
		time: at(minute).toISOString(),
		source: 'claude-code',
		collector: '1.0.0',
		session,
		...fields,
	})}\n`;
}

function sessionStart(order: number, minute: number, session: string = 'session-1'): string {
	return line(order, minute, session, { event: 'session_start', reason: 'startup' });
}

function agentStart(
	order: number,
	minute: number,
	agentId: string = 'agent-1',
	session: string = 'session-1',
): string {
	return line(order, minute, session, {
		event: 'agent_start',
		agentId,
		agentType: 'backend',
	});
}

function agentCall(order: number, minute: number, description: string): string {
	return line(order, minute, 'session-1', {
		event: 'agent_call',
		toolUseId: 'tool-1',
		agentType: 'backend',
		callerId: null,
		description,
	});
}

function request(order: number, minute: number): string {
	return line(order, minute, 'session-1', { event: 'request', auto: false, promptId: 'p1' });
}

function setup(
	files: Record<string, string | Uint8Array> = {},
	fileTime: number = ORIGIN,
	limits?: SessionLimits,
): Setup {
	let current: number = fileTime;
	const folder: MemoryProjectFolder = createMemoryProjectFolder('project', files, {
		now: (): Date => new Date(current),
	});
	return {
		folder,
		reader: createLiveReader(folder, limits),
		setFileTime: (value: number): void => {
			current = value;
		},
	};
}

function only(snapshot: LiveSnapshot): Session {
	const [session] = snapshot.sessions;
	if (session === undefined || snapshot.sessions.length !== 1) {
		throw new Error(`expected exactly one session, got ${snapshot.sessions.length}`);
	}
	return session;
}

function utf8(text: string): Uint8Array {
	return new TextEncoder().encode(text);
}

describe('createLiveReader', () => {
	describe('incremental reading', () => {
		it('should read only the bytes after the saved offset when the file grows', async () => {
			const first: string = sessionStart(1, 0) + agentStart(2, 1);
			const { folder, reader } = setup({ [EVENTS_FILE]: first });
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');
			await reader.poll(at(2), { full: false });
			folder.appendText(EVENTS_FILE, request(3, 2));

			const snapshot: LiveSnapshot = await reader.poll(at(3), { full: false });

			expect(spy).toHaveBeenNthCalledWith(1, EVENTS_FILE, 0);
			expect(spy).toHaveBeenNthCalledWith(2, EVENTS_FILE, utf8(first).length);
			expect(only(snapshot).requests).toHaveLength(1);
			expect(only(snapshot).calls).toHaveLength(1);
		});

		it('should not read the file again when it did not grow', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');
			await reader.poll(at(1), { full: false });
			await reader.poll(at(2), { full: false });

			expect(spy).toHaveBeenCalledTimes(1);
		});

		it('should join an unfinished line with the next read when the newline arrives later', async () => {
			const second: string = agentStart(2, 1);
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			await reader.poll(at(2), { full: false });
			folder.appendText(EVENTS_FILE, second.slice(0, 40));

			const partial: LiveSnapshot = await reader.poll(at(3), { full: false });
			folder.appendText(EVENTS_FILE, second.slice(40));
			const complete: LiveSnapshot = await reader.poll(at(4), { full: false });

			expect(only(partial).calls).toHaveLength(0);
			expect(only(complete).calls).toHaveLength(1);
		});

		it('should rebuild a multibyte character when a read cuts it in the middle', async () => {
			const content: Uint8Array = utf8(
				sessionStart(1, 0) + agentCall(2, 1, 'ação') + agentStart(3, 2),
			);
			const cut: number = content.indexOf(0xc3) + 1;
			let visible: number = cut;
			const { folder } = setup({ [EVENTS_FILE]: content });
			const reader: LiveReader = createLiveReader({
				...folder,
				stat: async (
					path: string,
				): Promise<{ size: number; lastModified: number } | null> => {
					const stat: { size: number; lastModified: number } | null =
						await folder.stat(path);
					return stat === null ? null : { ...stat, size: Math.min(stat.size, visible) };
				},
				readBytes: async (path: string, offset: number): Promise<Uint8Array | null> => {
					const bytes: Uint8Array | null = await folder.readBytes(path, offset);
					return bytes === null ? null : bytes.slice(0, Math.max(0, visible - offset));
				},
			});

			const partial: LiveSnapshot = await reader.poll(at(3), { full: false });
			visible = content.length;
			const complete: LiveSnapshot = await reader.poll(at(4), { full: false });

			expect(only(partial).calls).toHaveLength(0);
			expect(only(complete).calls[0]?.description).toBe('ação');
		});

		it('should discard the state and read from zero when the file shrinks', async () => {
			const { folder, reader } = setup({
				[EVENTS_FILE]: sessionStart(1, 0, 'old') + agentStart(2, 1, 'agent-1', 'old'),
			});
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');
			await reader.poll(at(2), { full: false });
			await folder.writeText(EVENTS_FILE, sessionStart(3, 2, 'new'));

			const snapshot: LiveSnapshot = await reader.poll(at(3), { full: false });

			expect(spy).toHaveBeenNthCalledWith(2, EVENTS_FILE, 0);
			expect(only(snapshot).id).toBe('new');
			expect(only(snapshot).calls).toHaveLength(0);
		});

		it('should drop the session when the file is deleted', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			await reader.poll(at(1), { full: false });
			await folder.remove(EVENTS_FILE);

			const snapshot: LiveSnapshot = await reader.poll(at(2), { full: false });

			expect(snapshot.sessions).toEqual([]);
		});

		it('should drop the session when the file is deleted between listing and stat', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			await reader.poll(at(1), { full: false });
			vi.spyOn(folder, 'stat').mockResolvedValue(null);

			const snapshot: LiveSnapshot = await reader.poll(at(2), { full: false });

			expect(snapshot.sessions).toEqual([]);
		});

		it('should drop the session when the file cannot be read after stat', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			await reader.poll(at(1), { full: false });
			folder.appendText(EVENTS_FILE, request(2, 1));
			const spy: MockInstance = vi.spyOn(folder, 'readBytes').mockResolvedValueOnce(null);

			const missing: LiveSnapshot = await reader.poll(at(2), { full: false });
			const recovered: LiveSnapshot = await reader.poll(at(3), { full: false });

			expect(missing.sessions).toEqual([]);
			expect(spy).toHaveBeenLastCalledWith(EVENTS_FILE, 0);
			expect(only(recovered).requests).toHaveLength(1);
		});
	});

	describe('lines', () => {
		it('should count a repeated event id once when the same line appears twice', async () => {
			const { reader } = setup({
				[EVENTS_FILE]: sessionStart(1, 0) + request(2, 1) + request(2, 1),
			});

			const snapshot: LiveSnapshot = await reader.poll(at(2), { full: false });

			expect(only(snapshot).requests).toHaveLength(1);
		});

		it('should ignore a repeated event id when it arrives in a later read', async () => {
			const duplicated: string = agentStart(2, 1);
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) + duplicated });
			await reader.poll(at(2), { full: false });
			folder.appendText(EVENTS_FILE, duplicated);

			const snapshot: LiveSnapshot = await reader.poll(at(3), { full: false });

			expect(only(snapshot).calls).toHaveLength(1);
		});

		it('should keep reading when a line is invalid', async () => {
			const { reader } = setup({
				[EVENTS_FILE]: `${sessionStart(1, 0)}not json\n{"v":1}\n${request(2, 1)}`,
			});

			const snapshot: LiveSnapshot = await reader.poll(at(2), { full: false });

			expect(only(snapshot).requests).toHaveLength(1);
		});
	});

	describe('active sessions', () => {
		it('should turn a call into no signal and then the session inactive when only now advances', async () => {
			const { folder, reader } = setup({
				[EVENTS_FILE]: sessionStart(1, 0) + agentStart(2, 1),
			});
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');

			const running: Session = only(await reader.poll(at(2), { full: false }));
			const silent: Session = only(await reader.poll(at(16), { full: false }));
			const inactive: Session = only(await reader.poll(at(31), { full: false }));

			expect(running.status).toBe('active');
			expect(running.calls[0]?.status).toBe('running');
			expect(silent.status).toBe('active');
			expect(silent.calls[0]?.status).toBe('no_signal');
			expect(inactive.status).toBe('inactive');
			expect(spy).toHaveBeenCalledTimes(1);
		});
	});

	describe('sessions that are not active', () => {
		async function inactiveSetup(): Promise<Setup & { spy: MockInstance }> {
			const made: Setup = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			await made.reader.poll(at(1), { full: false });
			const inactive: Session = only(await made.reader.poll(at(40), { full: false }));
			expect(inactive.status).toBe('inactive');
			return { ...made, spy: vi.spyOn(made.folder, 'readBytes') };
		}

		it('should not query the file when the poll is not full', async () => {
			const { folder, reader, spy } = await inactiveSetup();
			const stat: MockInstance = vi.spyOn(folder, 'stat');
			folder.appendText(EVENTS_FILE, request(2, 41));

			const snapshot: LiveSnapshot = await reader.poll(at(42), { full: false });

			expect(stat).not.toHaveBeenCalled();
			expect(spy).not.toHaveBeenCalled();
			expect(only(snapshot).status).toBe('inactive');
			expect(only(snapshot).requests).toHaveLength(0);
		});

		it('should query the file and read new bytes incrementally when the poll is full', async () => {
			const { folder, reader, spy } = await inactiveSetup();
			const size: number = utf8(sessionStart(1, 0)).length;
			folder.appendText(EVENTS_FILE, request(2, 41));

			const snapshot: LiveSnapshot = await reader.poll(at(42), { full: true });

			expect(spy).toHaveBeenCalledTimes(1);
			expect(spy).toHaveBeenCalledWith(EVENTS_FILE, size);
			expect(only(snapshot).status).toBe('active');
			expect(only(snapshot).requests).toHaveLength(1);
		});

		it('should keep the previous projection when the poll is full and no bytes were added', async () => {
			const { reader, spy } = await inactiveSetup();
			const before: Session = only(await reader.poll(at(41), { full: false }));

			const snapshot: LiveSnapshot = await reader.poll(at(42), { full: true });

			expect(spy).not.toHaveBeenCalled();
			expect(only(snapshot).status).toBe(before.status);
			expect(only(snapshot).status).toBe('inactive');
			expect(only(snapshot).calls).toEqual(before.calls);
		});
	});

	describe('modification time cutoff', () => {
		const cut: number = dayCut(at(0));
		const stale: number = cut - 1;

		it.each([[true], [false]])(
			'should not read a file changed before the day cut when full is %s',
			async (full: boolean) => {
				const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, -900) }, stale);
				const spy: MockInstance = vi.spyOn(folder, 'readBytes');

				const snapshot: LiveSnapshot = await reader.poll(at(0), { full });

				expect(spy).not.toHaveBeenCalled();
				expect(snapshot).toEqual({ sessions: [], skippedFiles: 0 });
			},
		);

		it('should read a file changed exactly at the day cut', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) }, cut);
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');

			await reader.poll(at(0), { full: false });

			expect(spy).toHaveBeenCalledTimes(1);
		});

		it('should read the whole file on the next poll when an old file changes', async () => {
			const { folder, reader, setFileTime } = setup(
				{ [EVENTS_FILE]: sessionStart(1, -900) },
				stale,
			);
			await reader.poll(at(0), { full: false });
			setFileTime(ORIGIN);
			folder.appendText(EVENTS_FILE, request(2, 0));

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

			expect(only(snapshot).startedAt).toBe(at(-900).toISOString());
			expect(only(snapshot).requests).toHaveLength(1);
		});

		it('should drop a known file when it falls behind the day cut', async () => {
			const { reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			const before: LiveSnapshot = await reader.poll(at(1), { full: false });

			const after: LiveSnapshot = await reader.poll(at(3 * 24 * 60), { full: true });

			expect(before.sessions).toHaveLength(1);
			expect(after.sessions).toEqual([]);
		});

		it('should show an ended session as ended when the app is opened later in the day', async () => {
			const { reader } = setup({
				[EVENTS_FILE]:
					sessionStart(1, 0) +
					agentStart(2, 1) +
					line(3, 2, 'session-1', { event: 'session_end', reason: 'other' }),
			});

			const session: Session = only(await reader.poll(at(3), { full: false }));

			expect(session.status).toBe('ended');
			expect(session.calls[0]?.status).toBe('no_signal');
		});
	});

	describe('reading limits', () => {
		const MIB: number = 1024 * 1024;

		function sized(
			count: number,
			sizeOf: (index: number) => number,
		): { reader: LiveReader; readBytes: Mock<ProjectFolder['readBytes']> } {
			const files: Record<string, string> = Object.fromEntries(
				Array.from({ length: count }, (_: unknown, index: number): [string, string] => [
					`events/s${String(index).padStart(4, '0')}.jsonl`,
					sessionStart(index + 1, 0, `s${index}`),
				]),
			);
			const { folder } = setup(files);
			const readBytes: Mock<ProjectFolder['readBytes']> = vi.fn<ProjectFolder['readBytes']>(
				(path: string, offset: number): Promise<Uint8Array | null> =>
					folder.readBytes(path, offset),
			);
			const reader: LiveReader = createLiveReader({
				...folder,
				readBytes,
				stat: async (path: string): Promise<FileStat | null> => {
					const stat: FileStat | null = await folder.stat(path);
					const index: number = Number(path.slice('events/s'.length, -'.jsonl'.length));
					return stat === null
						? null
						: { size: sizeOf(index), lastModified: stat.lastModified - index };
				},
			});
			return { reader, readBytes };
		}

		it.each<[number, number, number]>([
			[32 * MIB, 1, 0],
			[32 * MIB + 1, 0, 1],
		])(
			'should apply the limit per file to a file of %i bytes',
			async (size: number, read: number, skipped: number) => {
				const { reader, readBytes } = sized(1, () => size);

				const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

				expect(readBytes).toHaveBeenCalledTimes(read);
				expect(snapshot.skippedFiles).toBe(skipped);
			},
		);

		it('should skip the older files when the total would exceed 64 MiB', async () => {
			const { reader, readBytes } = sized(3, () => 32 * MIB);

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

			expect(readBytes.mock.calls.map(([path]: [string, number]): string => path)).toEqual([
				'events/s0000.jsonl',
				'events/s0001.jsonl',
			]);
			expect(snapshot.skippedFiles).toBe(1);
		});

		it('should read only the 500 most recent files', async () => {
			const { reader, readBytes } = sized(502, () => 100);

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

			expect(readBytes).toHaveBeenCalledTimes(500);
			expect(snapshot.skippedFiles).toBe(2);
		});
	});

	describe('listing', () => {
		it('should propagate the error when listing the events folder fails', async () => {
			const { folder, reader } = setup();
			vi.spyOn(folder, 'list').mockRejectedValue(new Error('list failed'));

			await expect(reader.poll(at(0), { full: false })).rejects.toThrow('list failed');
		});

		it('should return a snapshot without sessions when the events folder does not exist', async () => {
			const { reader } = setup();

			const snapshot: LiveSnapshot = await reader.poll(at(0), { full: false });

			expect(snapshot).toEqual({ sessions: [], skippedFiles: 0 });
		});

		it('should leave out a jsonl file that has no valid event', async () => {
			const { reader } = setup({
				[EVENTS_FILE]: 'garbage\n{"v":1}\n',
				'events/other.jsonl': '',
			});

			const snapshot: LiveSnapshot = await reader.poll(at(0), { full: false });

			expect(snapshot.sessions).toEqual([]);
		});

		it('should ignore files that are not jsonl', async () => {
			const { folder, reader } = setup({
				'events/notes.txt': sessionStart(1, 0),
				'events/nested/inner.jsonl': sessionStart(2, 0),
			});
			const spy: MockInstance = vi.spyOn(folder, 'readBytes');

			const snapshot: LiveSnapshot = await reader.poll(at(0), { full: false });

			expect(spy).not.toHaveBeenCalled();
			expect(snapshot.sessions).toEqual([]);
		});

		it('should ignore a jsonl entry with an invalid name and keep the valid session when listing', async () => {
			const { folder } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			const stat: Mock<ProjectFolder['stat']> = vi.fn<ProjectFolder['stat']>(
				(path: string): Promise<FileStat | null> => folder.stat(path),
			);
			const readBytes: Mock<ProjectFolder['readBytes']> = vi.fn<ProjectFolder['readBytes']>(
				(path: string, offset: number): Promise<Uint8Array | null> =>
					folder.readBytes(path, offset),
			);
			const reader: LiveReader = createLiveReader({
				...folder,
				list: async (path: string): Promise<DirectoryEntry[]> => [
					{ name: 'bad\\name.jsonl', kind: 'file' },
					...(await folder.list(path)),
				],
				stat,
				readBytes,
			});

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

			expect(only(snapshot).id).toBe('session-1');
			expect(stat.mock.calls.map((call: [string]): string => call[0])).toEqual([EVENTS_FILE]);
			expect(readBytes.mock.calls.map((call: [string, number]): string => call[0])).toEqual([
				EVENTS_FILE,
			]);
		});

		it('should return no sessions when the only jsonl entry has an invalid name', async () => {
			const { folder } = setup();
			const stat: Mock<ProjectFolder['stat']> = vi.fn<ProjectFolder['stat']>();
			const readBytes: Mock<ProjectFolder['readBytes']> = vi.fn<ProjectFolder['readBytes']>();
			const reader: LiveReader = createLiveReader({
				...folder,
				list: (): Promise<DirectoryEntry[]> =>
					Promise.resolve([{ name: 'a\\b.jsonl', kind: 'file' }]),
				stat,
				readBytes,
			});

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: true });

			expect(snapshot.sessions).toEqual([]);
			expect(stat).not.toHaveBeenCalled();
			expect(readBytes).not.toHaveBeenCalled();
		});

		it('should propagate the error when stat fails for a valid file', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			vi.spyOn(folder, 'stat').mockRejectedValue(new Error('stat failed'));

			await expect(reader.poll(at(1), { full: false })).rejects.toThrow('stat failed');
		});

		it('should propagate the error when reading the bytes fails for a valid file', async () => {
			const { folder, reader } = setup({ [EVENTS_FILE]: sessionStart(1, 0) });
			vi.spyOn(folder, 'readBytes').mockRejectedValue(new Error('read failed'));

			await expect(reader.poll(at(1), { full: false })).rejects.toThrow('read failed');
		});

		it('should return the sessions in the order of the listing', async () => {
			const { reader } = setup({
				'events/a.jsonl': sessionStart(1, 0, 'zeta'),
				'events/b.jsonl': sessionStart(2, 0, 'alpha'),
			});

			const snapshot: LiveSnapshot = await reader.poll(at(1), { full: false });

			expect(snapshot.sessions.map((session: Session): string => session.id)).toEqual([
				'zeta',
				'alpha',
			]);
		});
	});

	describe('custom limits', () => {
		const limits: SessionLimits = { noSignalMs: MINUTE, inactiveMs: 2 * MINUTE };

		it('should use the given limits when projecting and cutting off', async () => {
			const { reader } = setup(
				{ [EVENTS_FILE]: sessionStart(1, 0) + agentStart(2, 1) },
				ORIGIN,
				limits,
			);

			const running: Session = only(await reader.poll(at(1.5), { full: false }));
			const silent: Session = only(await reader.poll(at(2.5), { full: false }));
			const inactive: Session = only(await reader.poll(at(4), { full: false }));

			expect(running.calls[0]?.status).toBe('running');
			expect(silent.calls[0]?.status).toBe('no_signal');
			expect(silent.status).toBe('active');
			expect(inactive.status).toBe('inactive');
		});
	});
});

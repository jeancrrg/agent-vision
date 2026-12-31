import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { LiveLoopDeps } from './live-loop';

interface Mocks {
	createFolder: Mock;
	createReader: Mock;
	createLoop: Mock<(deps: LiveLoopDeps) => unknown>;
	loop: { start: Mock; setVisible: Mock; refresh: Mock; stop: Mock };
}

const mocks: Mocks = vi.hoisted((): Mocks => ({
	createFolder: vi.fn(),
	createReader: vi.fn(),
	createLoop: vi.fn(),
	loop: { start: vi.fn(), setVisible: vi.fn(), refresh: vi.fn(), stop: vi.fn() },
}));

vi.mock('../adapters/fs-access/fs-access-project-folder', () => ({
	createFsAccessProjectFolder: mocks.createFolder,
}));
vi.mock('../application/live/live-reader', () => ({
	createLiveReader: mocks.createReader,
}));
vi.mock('./live-loop', () => ({
	createLiveLoop: mocks.createLoop,
}));

class FakeDirectoryHandle {
	readonly name: string;

	constructor(name: string) {
		this.name = name;
	}
}

const FOLDER: object = { folder: true };
const READER: object = { reader: true };

let postMessageMock: Mock;
let setTimeoutMock: Mock;
let clearTimeoutMock: Mock;

async function load(): Promise<void> {
	vi.resetModules();
	vi.stubGlobal('onmessage', null);
	await import('./live.worker');
}

function send(data: unknown): void {
	const handler: unknown = Reflect.get(globalThis, 'onmessage');
	if (typeof handler !== 'function') throw new Error('onmessage not set');
	Reflect.apply(handler, globalThis, [{ data }]);
}

function openValid(): void {
	send({ type: 'open', handle: new FakeDirectoryHandle('agent-vision') });
}

function deps(): LiveLoopDeps {
	const created: LiveLoopDeps | undefined = mocks.createLoop.mock.calls[0]?.[0];
	if (created === undefined) throw new Error('loop not created');
	return created;
}

describe('live worker', () => {
	beforeEach(async () => {
		mocks.createFolder.mockReset().mockReturnValue(FOLDER);
		mocks.createReader.mockReset().mockReturnValue(READER);
		mocks.createLoop.mockReset().mockReturnValue(mocks.loop);
		mocks.loop.start.mockReset();
		mocks.loop.setVisible.mockReset();
		mocks.loop.refresh.mockReset();
		mocks.loop.stop.mockReset();
		postMessageMock = vi.fn();
		setTimeoutMock = vi.fn().mockReturnValue(7);
		clearTimeoutMock = vi.fn();
		vi.stubGlobal('postMessage', postMessageMock);
		vi.stubGlobal('setTimeout', setTimeoutMock);
		vi.stubGlobal('clearTimeout', clearTimeoutMock);
		vi.stubGlobal('FileSystemDirectoryHandle', FakeDirectoryHandle);
		await load();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('should create folder, reader and loop and start when a valid handle is opened', () => {
		const handle: FakeDirectoryHandle = new FakeDirectoryHandle('agent-vision');
		send({ type: 'open', handle });
		expect(mocks.createFolder).toHaveBeenCalledWith(handle);
		expect(mocks.createReader).toHaveBeenCalledWith(FOLDER);
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(deps().reader).toBe(READER);
		expect(mocks.loop.start).toHaveBeenCalledTimes(1);
	});

	it('should post the update message when the loop posts an update', () => {
		openValid();
		deps().post({ status: 'ready', snapshot: { sessions: [], skippedFiles: 1 } });
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'ready', snapshot: { sessions: [], skippedFiles: 1 } },
		});
	});

	it('should provide a clock that returns the current date', () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-03-04T05:06:07.000Z'));
		openValid();
		expect(deps().clock.now().toISOString()).toBe('2026-03-04T05:06:07.000Z');
	});

	it('should answer an error and accept a later open when the folder creation throws', () => {
		mocks.createFolder.mockImplementationOnce((): never => {
			throw new Error('folder');
		});
		expect(() => openValid()).not.toThrow();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
		expect(mocks.createLoop).not.toHaveBeenCalled();
		openValid();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(mocks.loop.start).toHaveBeenCalledTimes(1);
	});

	it('should answer an error and accept a later open when the reader creation throws', () => {
		mocks.createReader.mockImplementationOnce((): never => {
			throw new Error('reader');
		});
		expect(() => openValid()).not.toThrow();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
		expect(mocks.createLoop).not.toHaveBeenCalled();
		openValid();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(mocks.loop.start).toHaveBeenCalledTimes(1);
	});

	it('should answer an error and accept a later open when the loop creation throws', () => {
		mocks.createLoop.mockImplementationOnce((): never => {
			throw new Error('loop');
		});
		expect(() => openValid()).not.toThrow();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
		expect(mocks.loop.start).not.toHaveBeenCalled();
		openValid();
		expect(mocks.createLoop).toHaveBeenCalledTimes(2);
		expect(mocks.loop.start).toHaveBeenCalledTimes(1);
	});

	it('should answer an error and keep answering an error when the loop start throws', () => {
		mocks.loop.start.mockImplementationOnce((): never => {
			throw new Error('start');
		});
		expect(() => openValid()).not.toThrow();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
		postMessageMock.mockClear();
		expect(() => openValid()).not.toThrow();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it('should schedule with setTimeout and cancel with clearTimeout', () => {
		openValid();
		const run: () => void = vi.fn();
		const cancel: () => void = deps().schedule(run, 2000);
		expect(setTimeoutMock).toHaveBeenCalledWith(run, 2000);
		cancel();
		expect(clearTimeoutMock).toHaveBeenCalledWith(7);
	});

	it('should answer an error and create no loop when a loop already exists', () => {
		openValid();
		postMessageMock.mockClear();
		expect(() => openValid()).not.toThrow();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it('should answer an error without throwing when the handle is not a directory handle', () => {
		expect(() => send({ type: 'open', handle: { name: 'agent-vision' } })).not.toThrow();
		expect(mocks.createLoop).not.toHaveBeenCalled();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it('should answer an error without throwing when the handle is missing', () => {
		expect(() => send({ type: 'open' })).not.toThrow();
		expect(mocks.createLoop).not.toHaveBeenCalled();
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it.each(['.claude', 'loja', 'agent-vision-backup'])(
		'should answer an error and create no loop when the folder is named %s',
		(name: string) => {
			send({ type: 'open', handle: new FakeDirectoryHandle(name) });
			expect(mocks.createFolder).not.toHaveBeenCalled();
			expect(mocks.createLoop).not.toHaveBeenCalled();
			expect(postMessageMock).toHaveBeenCalledWith({
				type: 'update',
				update: { status: 'error' },
			});
		},
	);

	it('should keep answering an error when opened again after close', () => {
		openValid();
		send({ type: 'close' });
		postMessageMock.mockClear();
		openValid();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it('should keep answering an error when opened again after a poll error', () => {
		openValid();
		deps().post({ status: 'error' });
		postMessageMock.mockClear();
		openValid();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
		expect(postMessageMock).toHaveBeenCalledWith({
			type: 'update',
			update: { status: 'error' },
		});
	});

	it('should forward visibility, refresh and close to the loop', () => {
		openValid();
		send({ type: 'visibility', visible: false });
		send({ type: 'refresh' });
		send({ type: 'close' });
		expect(mocks.loop.setVisible).toHaveBeenCalledWith(false);
		expect(mocks.loop.refresh).toHaveBeenCalledTimes(1);
		expect(mocks.loop.stop).toHaveBeenCalledTimes(1);
	});

	it('should ignore visibility, refresh and close without throwing when not opened', () => {
		expect(() => {
			send({ type: 'visibility', visible: true });
			send({ type: 'refresh' });
			send({ type: 'close' });
		}).not.toThrow();
		expect(mocks.loop.setVisible).not.toHaveBeenCalled();
		expect(mocks.loop.refresh).not.toHaveBeenCalled();
		expect(mocks.loop.stop).not.toHaveBeenCalled();
		expect(postMessageMock).not.toHaveBeenCalled();
	});

	it('should ignore malformed messages without answering', () => {
		openValid();
		postMessageMock.mockClear();
		send(null);
		send(undefined);
		send('open');
		send({ type: 'unknown' });
		send({});
		send({ type: 'visibility', visible: 'yes' });
		send({ type: 'visibility' });
		expect(postMessageMock).not.toHaveBeenCalled();
		expect(mocks.loop.setVisible).not.toHaveBeenCalled();
		expect(mocks.createLoop).toHaveBeenCalledTimes(1);
	});
});

import { createFsAccessProjectFolder } from '../adapters/fs-access/fs-access-project-folder';
import { createLiveReader, type LiveReader } from '../application/live/live-reader';
import type { Clock } from '../ports/clock';
import type { LiveUpdate } from '../ports/live-feed';
import type { LiveWorkerRequest, LiveWorkerResponse } from '../ports/live-worker-protocol';
import { createLiveLoop, type LiveLoop } from './live-loop';

const clock: Clock = { now: (): Date => new Date() };

const DATA_FOLDER_NAME: string = 'agent-vision';

let loop: LiveLoop | null = null;

function respond(update: LiveUpdate): void {
	const response: LiveWorkerResponse = { type: 'update', update };
	postMessage(response);
}

function schedule(run: () => void, ms: number): () => void {
	const id: ReturnType<typeof setTimeout> = setTimeout(run, ms);
	return (): void => clearTimeout(id);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function parseRequest(data: unknown): LiveWorkerRequest | null {
	if (!isRecord(data)) return null;
	switch (data.type) {
		case 'open':
			return { type: 'open', handle: data.handle };
		case 'visibility':
			return typeof data.visible === 'boolean'
				? { type: 'visibility', visible: data.visible }
				: null;
		case 'refresh':
			return { type: 'refresh' };
		case 'close':
			return { type: 'close' };
		default:
			return null;
	}
}

function open(handle: unknown): void {
	if (
		loop !== null ||
		!(handle instanceof FileSystemDirectoryHandle) ||
		handle.name.toLowerCase() !== DATA_FOLDER_NAME
	) {
		respond({ status: 'error' });
		return;
	}
	try {
		const reader: LiveReader = createLiveReader(createFsAccessProjectFolder(handle));
		loop = createLiveLoop({ reader, clock, post: respond, schedule });
		loop.start();
	} catch {
		respond({ status: 'error' });
	}
}

onmessage = (event: MessageEvent<unknown>): void => {
	const request: LiveWorkerRequest | null = parseRequest(event.data);
	if (request === null) return;
	switch (request.type) {
		case 'open':
			open(request.handle);
			break;
		case 'visibility':
			loop?.setVisible(request.visible);
			break;
		case 'refresh':
			loop?.refresh();
			break;
		case 'close':
			loop?.stop();
			break;
	}
};

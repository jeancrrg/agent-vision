import type { Tokens } from '../../contract/event';
import type { Session } from '../../domain/session';
import type { FolderGrant } from '../../ports/folder-picker';
import type { LiveFeed, LiveSnapshot, LiveUpdate } from '../../ports/live-feed';
import type { LiveWorkerRequest } from '../../ports/live-worker-protocol';

export interface WorkerLike {
	postMessage(message: LiveWorkerRequest): void;
	onmessage: ((event: MessageEvent<unknown>) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	terminate(): void;
}

export interface LiveWorkerFeedDependencies {
	grant: FolderGrant;
	createWorker: () => WorkerLike;
	isVisible: () => boolean;
	onVisibilityChange: (listener: () => void) => () => void;
}

type Listener = (update: LiveUpdate) => void;

interface ActiveWorker {
	worker: WorkerLike;
	stopVisibility: () => void;
	last: LiveUpdate | null;
}

const ERROR_UPDATE: LiveUpdate = { status: 'error' };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isTeam(value: unknown): value is readonly string[] {
	return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}

function isText(value: unknown): value is string {
	return typeof value === 'string';
}

function isOptionalText(value: unknown): boolean {
	return value === undefined || isText(value);
}

function isTokens(value: unknown): value is Tokens {
	return (
		isRecord(value) &&
		typeof value.input === 'number' &&
		typeof value.output === 'number' &&
		typeof value.cacheRead === 'number' &&
		typeof value.cacheWrite === 'number'
	);
}

function isRequest(value: unknown): boolean {
	return (
		isRecord(value) && isText(value.id) && isText(value.time) && typeof value.auto === 'boolean'
	);
}

function isCall(value: unknown): boolean {
	return (
		isRecord(value) &&
		isText(value.id) &&
		isText(value.agentType) &&
		isText(value.startedAt) &&
		isOptionalText(value.endedAt) &&
		isOptionalText(value.requestId) &&
		isOptionalText(value.description) &&
		(value.callerId === undefined || value.callerId === null || isText(value.callerId)) &&
		(value.tokens === undefined || value.tokens === null || isTokens(value.tokens)) &&
		(value.status === 'running' || value.status === 'done' || value.status === 'no_signal')
	);
}

function isSession(value: unknown): boolean {
	return (
		isRecord(value) &&
		isText(value.id) &&
		isText(value.startedAt) &&
		isText(value.lastEventAt) &&
		isOptionalText(value.endedAt) &&
		(value.status === 'active' || value.status === 'inactive' || value.status === 'ended') &&
		Array.isArray(value.requests) &&
		value.requests.every(isRequest) &&
		Array.isArray(value.calls) &&
		value.calls.every(isCall) &&
		(value.orchestratorTokens === undefined || isTokens(value.orchestratorTokens)) &&
		isTokens(value.tokensTotal)
	);
}

function isSessions(value: unknown): value is readonly Session[] {
	return Array.isArray(value) && value.every(isSession);
}

function isSnapshot(value: unknown): value is LiveSnapshot {
	return isRecord(value) && isTeam(value.team) && isSessions(value.sessions);
}

function parseUpdate(data: unknown): LiveUpdate | null {
	if (!isRecord(data) || data.type !== 'update' || !isRecord(data.update)) return null;
	const update: Record<string, unknown> = data.update;
	if (update.status === 'error') return ERROR_UPDATE;
	if (update.status === 'ready' && isSnapshot(update.snapshot)) {
		return { status: 'ready', snapshot: update.snapshot };
	}
	return null;
}

export function createLiveWorkerFeed({
	grant,
	createWorker,
	isVisible,
	onVisibilityChange,
}: LiveWorkerFeedDependencies): LiveFeed {
	const listeners: Set<Listener> = new Set<Listener>();
	let active: ActiveWorker | null = null;

	function deliver(current: ActiveWorker, update: LiveUpdate): void {
		if (active !== current) return;
		current.last = update;
		for (const listener of [...listeners]) listener(update);
	}

	function start(): ActiveWorker {
		const worker: WorkerLike = createWorker();
		const created: ActiveWorker = { worker, stopVisibility: (): void => undefined, last: null };
		worker.onmessage = (event: MessageEvent<unknown>): void => {
			deliver(created, parseUpdate(event.data) ?? ERROR_UPDATE);
		};
		worker.onerror = (): void => deliver(created, ERROR_UPDATE);
		try {
			created.stopVisibility = onVisibilityChange((): void => {
				worker.postMessage({ type: 'visibility', visible: isVisible() });
			});
			worker.postMessage({ type: 'open', handle: grant.handle });
			worker.postMessage({ type: 'visibility', visible: isVisible() });
		} catch (error) {
			created.stopVisibility();
			worker.onmessage = null;
			worker.onerror = null;
			worker.terminate();
			throw error;
		}
		return created;
	}

	function stop(current: ActiveWorker): void {
		current.stopVisibility();
		current.worker.onmessage = null;
		current.worker.onerror = null;
		try {
			current.worker.postMessage({ type: 'close' });
		} catch {
			return;
		} finally {
			current.worker.terminate();
		}
	}

	return {
		subscribe(listener: Listener): () => void {
			listeners.add(listener);
			if (active === null) {
				try {
					active = start();
				} catch {
					active = null;
					listeners.delete(listener);
					listener(ERROR_UPDATE);
					return (): void => undefined;
				}
			} else if (active.last) {
				listener(active.last);
			}
			let subscribed: boolean = true;
			return (): void => {
				if (!subscribed) return;
				subscribed = false;
				listeners.delete(listener);
				if (listeners.size === 0 && active) {
					const current: ActiveWorker = active;
					active = null;
					stop(current);
				}
			};
		},
	};
}

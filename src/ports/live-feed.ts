import type { Session } from '../domain/session';

export interface LiveSnapshot {
	sessions: readonly Session[];
	skippedFiles: number;
}

export type LiveUpdate = { status: 'ready'; snapshot: LiveSnapshot } | { status: 'error' };

export interface LiveFeed {
	subscribe(listener: (update: LiveUpdate) => void): () => void;
}

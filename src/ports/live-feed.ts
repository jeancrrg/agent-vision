import type { Session } from '../domain/session';

export interface LiveSnapshot {
	team: readonly string[];
	sessions: readonly Session[];
}

export type LiveUpdate = { status: 'ready'; snapshot: LiveSnapshot } | { status: 'error' };

export interface LiveFeed {
	subscribe(listener: (update: LiveUpdate) => void): () => void;
}

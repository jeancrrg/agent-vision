import { useEffect, useState } from 'react';
import type { LiveFeed, LiveUpdate } from '../../application/live-feed';
import { callChanges, type CallChange } from '../../domain/call-changes';
import type { Session } from '../../domain/session';

export type LiveView = { status: 'loading' } | LiveUpdate;

export interface Announcement extends CallChange {
	id: number;
}

export interface LiveState {
	view: LiveView;
	announcements: Announcement[];
	retry: () => void;
}

const MAX_ANNOUNCEMENTS: number = 20;

interface Snapshot {
	view: LiveView;
	announcements: Announcement[];
}

function append(log: Announcement[], changes: readonly CallChange[]): Announcement[] {
	const lastId: number = log.at(-1)?.id ?? 0;
	return [
		...log,
		...changes.map((change: CallChange, index: number): Announcement => ({
			...change,
			id: lastId + index + 1,
		})),
	].slice(-MAX_ANNOUNCEMENTS);
}

export function useLiveSnapshot(feed: LiveFeed): LiveState {
	const [attempt, setAttempt] = useState<number>(0);
	const [state, setState] = useState<Snapshot>({
		view: { status: 'loading' },
		announcements: [],
	});

	useEffect(() => {
		let previous: readonly Session[] | null = null;
		return feed.subscribe((update: LiveUpdate): void => {
			if (update.status === 'error') {
				setState(({ announcements }: Snapshot): Snapshot => ({
					view: update,
					announcements,
				}));
				return;
			}
			const changes: CallChange[] = previous
				? callChanges(previous, update.snapshot.sessions)
				: [];
			previous = update.snapshot.sessions;
			setState(({ announcements }: Snapshot): Snapshot => ({
				view: update,
				announcements: append(announcements, changes),
			}));
		});
	}, [feed, attempt]);

	return { ...state, retry: (): void => setAttempt((count: number) => count + 1) };
}

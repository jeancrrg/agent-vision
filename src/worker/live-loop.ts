import type { LiveReader } from '../application/live/live-reader';
import type { Clock } from '../ports/clock';
import type { LiveSnapshot, LiveUpdate } from '../ports/live-feed';

export interface LiveLoop {
	start(): void;
	setVisible(visible: boolean): void;
	refresh(): void;
	stop(): void;
}

export interface LiveLoopDeps {
	reader: LiveReader;
	clock: Clock;
	post: (update: LiveUpdate) => void;
	schedule: (run: () => void, ms: number) => () => void;
}

const POLL_INTERVAL_MS: number = 2000;
const FULL_INTERVAL_MS: number = 10000;

export function createLiveLoop({ reader, clock, post, schedule }: LiveLoopDeps): LiveLoop {
	let visible: boolean = true;
	let stopped: boolean = false;
	let polling: boolean = false;
	let pending: boolean = false;
	let cancelNext: (() => void) | null = null;
	let lastFullAt: number | null = null;
	let lastSent: string | null = null;

	function cancelScheduled(): void {
		cancelNext?.();
		cancelNext = null;
	}

	function scheduleNext(): void {
		cancelScheduled();
		if (stopped || !visible) return;
		cancelNext = schedule((): void => {
			cancelNext = null;
			void poll();
		}, POLL_INTERVAL_MS);
	}

	async function poll(): Promise<void> {
		if (stopped || polling) return;
		polling = true;
		const now: Date = clock.now();
		const full: boolean =
			lastFullAt === null ||
			now.getTime() < lastFullAt ||
			now.getTime() - lastFullAt >= FULL_INTERVAL_MS;
		if (full) lastFullAt = now.getTime();
		try {
			const snapshot: LiveSnapshot = await reader.poll(now, { full });
			if (stopped) return;
			const serialized: string = JSON.stringify(snapshot);
			if (serialized !== lastSent) {
				lastSent = serialized;
				post({ status: 'ready', snapshot });
			}
		} catch {
			if (stopped) return;
			stopped = true;
			pending = false;
			post({ status: 'error' });
			return;
		} finally {
			polling = false;
		}
		if (pending) {
			pending = false;
			void poll();
			return;
		}
		scheduleNext();
	}

	function pollNow(): void {
		cancelScheduled();
		if (polling) {
			pending = true;
			return;
		}
		void poll();
	}

	return {
		start(): void {
			pollNow();
		},
		setVisible(next: boolean): void {
			if (next === visible) return;
			visible = next;
			if (visible) pollNow();
			else {
				pending = false;
				cancelScheduled();
			}
		},
		refresh(): void {
			pollNow();
		},
		stop(): void {
			stopped = true;
			pending = false;
			cancelScheduled();
		},
	};
}

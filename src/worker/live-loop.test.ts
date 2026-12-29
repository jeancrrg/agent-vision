import { describe, expect, it } from 'vitest';
import type { LiveReader, PollOptions } from '../application/live/live-reader';
import type { Clock } from '../ports/clock';
import type { LiveSnapshot, LiveUpdate } from '../ports/live-feed';
import { createLiveLoop, type LiveLoop } from './live-loop';

const ORIGIN: number = Date.parse('2026-01-01T10:00:00.000Z');

interface PollCall {
	now: Date;
	full: boolean;
}

interface Deferred {
	resolve: (snapshot: LiveSnapshot) => void;
	reject: (error: Error) => void;
}

interface FakeTimer {
	run: () => void;
	ms: number;
	cancelled: boolean;
	fired: boolean;
}

interface Setup {
	loop: LiveLoop;
	calls: PollCall[];
	posted: LiveUpdate[];
	timers: FakeTimer[];
	setNow: (value: number) => void;
	settle: (snapshot?: LiveSnapshot) => Promise<void>;
	fail: () => Promise<void>;
	fire: () => Promise<void>;
	active: () => FakeTimer[];
}

function snapshot(...team: string[]): LiveSnapshot {
	return { team, sessions: [] };
}

async function flush(): Promise<void> {
	for (let index: number = 0; index < 10; index += 1) {
		await Promise.resolve();
	}
}

function setup(): Setup {
	let now: number = ORIGIN;
	const calls: PollCall[] = [];
	const waiting: Deferred[] = [];
	const posted: LiveUpdate[] = [];
	const timers: FakeTimer[] = [];
	const clock: Clock = { now: (): Date => new Date(now) };
	const reader: LiveReader = {
		poll: (at: Date, options: PollOptions): Promise<LiveSnapshot> => {
			calls.push({ now: at, full: options.full });
			return new Promise<LiveSnapshot>(
				(resolve: (value: LiveSnapshot) => void, reject: (reason: Error) => void): void => {
					waiting.push({ resolve, reject });
				},
			);
		},
	};
	const loop: LiveLoop = createLiveLoop({
		reader,
		clock,
		post: (update: LiveUpdate): void => {
			posted.push(update);
		},
		schedule: (run: () => void, ms: number): (() => void) => {
			const timer: FakeTimer = { run, ms, cancelled: false, fired: false };
			timers.push(timer);
			return (): void => {
				timer.cancelled = true;
			};
		},
	});
	const active = (): FakeTimer[] =>
		timers.filter((timer: FakeTimer): boolean => !timer.cancelled && !timer.fired);
	return {
		loop,
		calls,
		posted,
		timers,
		setNow: (value: number): void => {
			now = value;
		},
		settle: async (value: LiveSnapshot = snapshot()): Promise<void> => {
			const next: Deferred | undefined = waiting.shift();
			if (next === undefined) throw new Error('no poll in flight');
			next.resolve(value);
			await flush();
		},
		fail: async (): Promise<void> => {
			const next: Deferred | undefined = waiting.shift();
			if (next === undefined) throw new Error('no poll in flight');
			next.reject(new Error('boom'));
			await flush();
		},
		fire: async (): Promise<void> => {
			const timer: FakeTimer | undefined = active()[0];
			if (timer === undefined) throw new Error('no timer');
			timer.fired = true;
			timer.run();
			await flush();
		},
		active,
	};
}

describe('createLiveLoop', () => {
	it('should run a full poll at start', () => {
		const s: Setup = setup();
		s.loop.start();
		expect(s.calls).toHaveLength(1);
		expect(s.calls[0]?.full).toBe(true);
		expect(s.calls[0]?.now.getTime()).toBe(ORIGIN);
	});

	it('should schedule the next poll only after the current one ends', async () => {
		const s: Setup = setup();
		s.loop.start();
		await flush();
		expect(s.timers).toHaveLength(0);
		await s.settle();
		expect(s.active()).toHaveLength(1);
		expect(s.active()[0]?.ms).toBe(2000);
	});

	it('should run a non full poll when less than ten seconds passed since the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN + 9999);
		await s.fire();
		expect(s.calls).toHaveLength(2);
		expect(s.calls[1]?.full).toBe(false);
	});

	it('should run a full poll when ten seconds passed since the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN + 10000);
		await s.fire();
		expect(s.calls[1]?.full).toBe(true);
	});

	it('should run a non full poll when a refresh comes less than ten seconds after the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN + 9999);
		s.loop.refresh();
		expect(s.calls).toHaveLength(2);
		expect(s.calls[1]?.full).toBe(false);
	});

	it('should run a full poll when a refresh comes ten seconds after the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN + 10000);
		s.loop.refresh();
		expect(s.calls).toHaveLength(2);
		expect(s.calls[1]?.full).toBe(true);
	});

	it('should run a non full poll when the tab returns less than ten seconds after the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(false);
		s.setNow(ORIGIN + 9999);
		s.loop.setVisible(true);
		expect(s.calls).toHaveLength(2);
		expect(s.calls[1]?.full).toBe(false);
	});

	it('should run a full poll when the tab returns ten seconds after the last full one', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(false);
		s.setNow(ORIGIN + 10000);
		s.loop.setVisible(true);
		expect(s.calls).toHaveLength(2);
		expect(s.calls[1]?.full).toBe(true);
	});

	it('should measure the full interval from the last full poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN + 10000);
		await s.fire();
		await s.settle();
		s.setNow(ORIGIN + 12000);
		await s.fire();
		expect(s.calls[2]?.full).toBe(false);
	});

	it('should run a full poll when the clock goes backwards', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.setNow(ORIGIN - 1);
		await s.fire();
		expect(s.calls[1]?.full).toBe(true);
	});

	it('should not schedule a new poll when the tab is hidden before the poll ends', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.setVisible(false);
		await s.settle();
		expect(s.timers).toHaveLength(0);
	});

	it('should cancel the pending timer when the tab becomes hidden', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(false);
		expect(s.timers[0]?.cancelled).toBe(true);
		expect(s.active()).toHaveLength(0);
	});

	it('should poll immediately when the tab becomes visible again', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(false);
		s.loop.setVisible(true);
		expect(s.calls).toHaveLength(2);
		await s.settle();
		expect(s.active()).toHaveLength(1);
	});

	it('should do nothing when visibility is set to the same value', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(true);
		expect(s.calls).toHaveLength(1);
		expect(s.active()).toHaveLength(1);
		s.loop.setVisible(false);
		s.loop.setVisible(false);
		expect(s.calls).toHaveLength(1);
	});

	it('should not start a second poll when a refresh arrives during a poll', () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		expect(s.calls).toHaveLength(1);
	});

	it('should repeat once without waiting when a refresh arrives during a poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		await s.settle();
		expect(s.calls).toHaveLength(2);
		expect(s.timers).toHaveLength(0);
		await s.settle();
		expect(s.calls).toHaveLength(2);
		expect(s.active()).toHaveLength(1);
	});

	it('should collapse three refreshes during a poll into one repetition', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		s.loop.refresh();
		s.loop.refresh();
		await s.settle();
		await s.settle();
		expect(s.calls).toHaveLength(2);
		expect(s.active()).toHaveLength(1);
	});

	it('should repeat once when the tab hides and shows during a poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.setVisible(false);
		s.loop.setVisible(true);
		await s.settle();
		await s.settle();
		expect(s.calls).toHaveLength(2);
		expect(s.active()).toHaveLength(1);
	});

	it('should drop the pending repetition and schedule nothing when the tab hides during a poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		s.loop.setVisible(false);
		await s.settle();
		expect(s.calls).toHaveLength(1);
		expect(s.timers).toHaveLength(0);
	});

	it('should not post again when the snapshot is equal', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle(snapshot('a'));
		await s.fire();
		await s.settle(snapshot('a'));
		expect(s.posted).toEqual([{ status: 'ready', snapshot: snapshot('a') }]);
	});

	it('should post again when the snapshot changes', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle(snapshot('a'));
		await s.fire();
		await s.settle(snapshot('a', 'b'));
		expect(s.posted).toHaveLength(2);
		expect(s.posted[1]).toEqual({ status: 'ready', snapshot: snapshot('a', 'b') });
	});

	it('should not post when a refresh brings no change', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle(snapshot('a'));
		s.loop.refresh();
		await s.settle(snapshot('a'));
		expect(s.posted).toHaveLength(1);
	});

	it('should post a single error and end the cycle when the reader fails', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.fail();
		expect(s.posted).toEqual([{ status: 'error' }]);
		expect(s.timers).toHaveLength(0);
		s.loop.refresh();
		s.loop.setVisible(false);
		s.loop.setVisible(true);
		await flush();
		expect(s.calls).toHaveLength(1);
		expect(s.posted).toHaveLength(1);
	});

	it('should clear the pending repetition when the reader fails', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		await s.fail();
		expect(s.calls).toHaveLength(1);
		expect(s.posted).toEqual([{ status: 'error' }]);
	});

	it('should post a single error when the reader fails during the repetition', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.refresh();
		await s.settle(snapshot('a'));
		await s.fail();
		expect(s.posted).toEqual([
			{ status: 'ready', snapshot: snapshot('a') },
			{ status: 'error' },
		]);
		expect(s.timers).toHaveLength(0);
	});

	it('should neither post nor reschedule when stopped during a poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.stop();
		await s.settle(snapshot('a'));
		expect(s.posted).toHaveLength(0);
		expect(s.timers).toHaveLength(0);
	});

	it('should neither post an error nor reschedule when stopped before the reader fails', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.stop();
		await s.fail();
		expect(s.posted).toHaveLength(0);
		expect(s.timers).toHaveLength(0);
	});

	it('should cancel the pending timer when stopped', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.stop();
		expect(s.timers[0]?.cancelled).toBe(true);
	});

	it('should not poll when started after stop', () => {
		const s: Setup = setup();
		s.loop.stop();
		s.loop.start();
		s.loop.refresh();
		s.loop.setVisible(false);
		s.loop.setVisible(true);
		expect(s.calls).toHaveLength(0);
	});

	it('should repeat once when started twice during a poll', async () => {
		const s: Setup = setup();
		s.loop.start();
		s.loop.start();
		await s.settle();
		await s.settle();
		expect(s.calls).toHaveLength(2);
		expect(s.active()).toHaveLength(1);
	});

	it('should poll again when started twice after the first poll ended', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.start();
		expect(s.calls).toHaveLength(2);
		expect(s.timers[0]?.cancelled).toBe(true);
	});

	it('should poll once and not schedule the next when refreshed while hidden', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.setVisible(false);
		s.loop.refresh();
		expect(s.calls).toHaveLength(2);
		await s.settle();
		expect(s.active()).toHaveLength(0);
	});

	it('should cancel the timer when a refresh replaces it', async () => {
		const s: Setup = setup();
		s.loop.start();
		await s.settle();
		s.loop.refresh();
		expect(s.timers[0]?.cancelled).toBe(true);
		expect(s.calls).toHaveLength(2);
	});
});

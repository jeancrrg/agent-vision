import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { sessionsInProgress, type AgentCall, type Session } from '../../domain/session';
import type { Clock } from '../../ports/clock';
import type { LiveSnapshot, LiveUpdate } from '../../ports/live-feed';
import { createDemoLiveFeed } from './demo-live-feed';

const NOW: Date = new Date('2026-01-01T12:00:00.000Z');
const clock: Clock = { now: (): Date => new Date() };

type Listener = Mock<(update: LiveUpdate) => void>;

function latest(listener: Listener): LiveSnapshot {
	const update: LiveUpdate | undefined = listener.mock.lastCall?.[0];
	if (update?.status !== 'ready') throw new Error('sem snapshot');
	return update.snapshot;
}

describe('createDemoLiveFeed', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should deliver the demo sessions in progress as soon as subscribed', () => {
		const listener: Listener = vi.fn<(update: LiveUpdate) => void>();

		const stop: () => void = createDemoLiveFeed(clock).subscribe(listener);

		const { skippedFiles, sessions }: LiveSnapshot = latest(listener);
		expect(skippedFiles).toBe(0);
		expect(sessionsInProgress(sessions).map(({ id }: Session): string => id)).toEqual([
			'demo-1',
			'demo-5',
			'demo-6',
			'demo-3',
			'demo-2',
		]);
		stop();
	});

	it('should cover running, done, lost, nested and automatic calls', () => {
		const listener: Listener = vi.fn<(update: LiveUpdate) => void>();

		const stop: () => void = createDemoLiveFeed(clock).subscribe(listener);

		const first: Session = latest(listener).sessions[0]!;
		expect(first.calls.map(({ id, status }: AgentCall): string => `${id}:${status}`)).toEqual([
			'a1:done',
			'a2:no_signal',
			'a3:done',
			'a4:done',
			'a5:running',
			'a6:running',
			'a7:done',
			'a8:running',
		]);
		expect(first.calls.find(({ id }: AgentCall): boolean => id === 'a7')?.callerId).toBe('a6');
		expect(first.calls.find(({ id }: AgentCall): boolean => id === 'a3')?.tokens).toBeNull();
		expect(first.requests.map(({ auto }: { auto: boolean }): boolean => auto)).toEqual([
			false,
			false,
			true,
		]);
		stop();
	});

	it('should refresh every 2 seconds and stop after unsubscribing', () => {
		const listener: Listener = vi.fn<(update: LiveUpdate) => void>();
		const stop: () => void = createDemoLiveFeed(clock).subscribe(listener);

		vi.advanceTimersByTime(4000);
		expect(listener).toHaveBeenCalledTimes(3);

		stop();
		vi.advanceTimersByTime(4000);
		expect(listener).toHaveBeenCalledTimes(3);
	});

	it('should mark the open calls without signal when 15 minutes pass', () => {
		const listener: Listener = vi.fn<(update: LiveUpdate) => void>();
		const stop: () => void = createDemoLiveFeed(clock).subscribe(listener);

		vi.advanceTimersByTime(16 * 60 * 1000);

		const first: Session = latest(listener).sessions[0]!;
		expect(
			first.calls.filter(({ status }: AgentCall): boolean => status === 'running'),
		).toEqual([]);
		stop();
	});
});

import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, CallStatus, Session } from '../../domain/session';
import { createCrewStage, type CrewStage } from './crew-stage';
import type { Actor } from './office-plan';

function call(
	agentType: string,
	status: CallStatus = 'running',
	id: string = agentType,
	second: number = 0,
): AgentCall {
	return {
		id,
		agentType,
		callerId: null,
		status,
		startedAt: new Date(Date.UTC(2026, 0, 1, 10, 0, second)).toISOString(),
	};
}

function session(calls: AgentCall[], id: string = 'session-1'): Session {
	return {
		id,
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:00:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

let frames: Map<number, FrameRequestCallback> = new Map<number, FrameRequestCallback>();
let nextFrame: number = 0;
let time: number = 0;

// Runs the pending frame as if so many milliseconds had passed.
function frame(elapsed: number): void {
	const pending: FrameRequestCallback[] = [...frames.values()];
	frames = new Map<number, FrameRequestCallback>();
	time += elapsed;
	for (const callback of pending) callback(time);
}

function frameUntil(done: () => boolean): void {
	for (let count: number = 0; count < 1000 && !done(); count += 1) frame(100);
	if (!done()) throw new Error('never happened');
}

function only(stage: CrewStage): Actor | undefined {
	return stage.actors()[0];
}

function named(stage: CrewStage, name: string): Actor | undefined {
	return stage.actors().find(({ agentType }: Actor): boolean => agentType === name);
}

// A stage with an empty office on screen and someone watching it.
function watched(): { stage: CrewStage; listener: Mock<() => void>; stop: () => void } {
	const stage: CrewStage = createCrewStage();
	const listener: Mock<() => void> = vi.fn<() => void>();
	stage.show(session([]));
	const stop: () => void = stage.subscribe(listener);
	return { stage, listener, stop };
}

beforeEach((): void => {
	frames = new Map<number, FrameRequestCallback>();
	time = 0;
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
		nextFrame += 1;
		frames.set(nextFrame, callback);
		return nextFrame;
	});
	vi.stubGlobal('cancelAnimationFrame', (handle: number): void => {
		frames.delete(handle);
	});
});

afterEach((): void => {
	vi.unstubAllGlobals();
});

describe('the frames', () => {
	it('should move no more than a tenth of a second when a frame comes late', () => {
		const { stage } = watched();
		stage.show(session([call('alpha')]));
		frame(16);

		frame(60000);

		expect(only(stage)).toMatchObject({ x: 418, y: 196 });
		expect(frames.size).toBe(1);
	});

	it('should ask for no frame when nothing moves', () => {
		const { stage } = watched();

		stage.show(session([call('alpha', 'done')]));
		stage.show(session([call('alpha', 'done')]));
		frameUntil((): boolean => only(stage)?.spot === 'rest' && frames.size === 0);

		expect(frames.size).toBe(0);
	});

	it('should stop asking for frames when the robot settles at its bay', () => {
		const { stage } = watched();
		stage.show(session([call('alpha')]));
		expect(frames.size).toBe(1);

		frameUntil((): boolean => frames.size === 0);

		expect(only(stage)?.spot).toBe('bay');
	});

	it('should cancel the pending frame when the last listener leaves', () => {
		const { stage, stop } = watched();
		stage.show(session([call('alpha')]));

		stop();

		expect(frames.size).toBe(0);
	});

	it('should pick the walk up again when a listener comes back', () => {
		const { stage, stop } = watched();
		stage.show(session([call('alpha')]));

		stop();
		stage.subscribe((): void => undefined);

		expect(frames.size).toBe(1);
	});
});

describe('the actors', () => {
	it('should keep the same list and stay quiet when nothing visible changes', () => {
		const { stage, listener } = watched();
		stage.show(session([call('alpha', 'done')]));
		const before: readonly Actor[] = stage.actors();
		listener.mockClear();

		stage.show(session([call('alpha', 'done')]));

		expect(stage.actors()).toBe(before);
		expect(listener).not.toHaveBeenCalled();
	});

	it('should show nothing from the previous session when another one is shown', () => {
		const { stage } = watched();
		stage.show(session([call('alpha')]));

		stage.show(session([call('beta')], 'session-2'));

		expect(stage.actors()).toEqual([
			expect.objectContaining({ agentType: 'beta', spot: 'bay' }),
		]);
		expect(frames.size).toBe(0);
	});

	it('should be empty when there is no session', () => {
		const { stage } = watched();
		stage.show(session([call('alpha')]));

		stage.show(null);

		expect(stage.actors()).toEqual([]);
		expect(stage.outOfScene()).toBe(0);
		expect(frames.size).toBe(0);
	});
});

describe('reduced motion', () => {
	function still(): CrewStage {
		const stage: CrewStage = createCrewStage();
		stage.setStill(true);
		stage.show(session([]));
		stage.subscribe((): void => undefined);
		return stage;
	}

	it('should jump from the rest room to the bay and back when the call starts and ends', () => {
		const stage: CrewStage = still();
		stage.show(session([call('alpha', 'done', 'old')]));
		expect(only(stage)?.spot).toBe('rest');

		stage.show(session([call('alpha', 'done', 'old'), call('alpha', 'running', 'new', 1)]));
		expect(only(stage)).toMatchObject({ spot: 'bay', pose: 'seated' });
		expect(only(stage)?.walk).toBeUndefined();

		stage.show(session([call('alpha', 'done', 'old'), call('alpha', 'done', 'new', 1)]));
		expect(only(stage)?.spot).toBe('rest');
		expect(frames.size).toBe(0);
	});

	it('should put the walking robot straight at its bay when turned on with the screen open', () => {
		const { stage } = watched();
		stage.show(session([call('alpha')]));
		frame(16);
		frame(100);

		stage.setStill(true);

		expect(only(stage)).toMatchObject({ spot: 'bay', pose: 'seated' });
		expect(frames.size).toBe(0);
	});

	it('should walk no one when turned off with the screen open', () => {
		const stage: CrewStage = still();
		stage.show(session([call('alpha')]));

		stage.setStill(false);

		expect(only(stage)?.spot).toBe('bay');
		expect(frames.size).toBe(0);
	});

	const nine: AgentCall[] = Array.from({ length: 9 }, (_: unknown, index: number): AgentCall =>
		call(`agent-${index}`, 'running', `agent-${index}`, index),
	);

	it('should keep the tenth agent waiting in sight when it was at the rest room', () => {
		const stage: CrewStage = still();
		const before: AgentCall = call('agent-9', 'done', 'old', 9);
		stage.show(session([before]));

		stage.show(session([before, ...nine, call('agent-9', 'running', 'new', 10)]));

		expect(named(stage, 'agent-9')).toMatchObject({ spot: 'rest', pose: 'standing' });
		expect(stage.outOfScene()).toBe(0);
	});

	it('should only count the tenth agent when it was never in the scene', () => {
		const stage: CrewStage = still();

		stage.show(session([...nine, call('agent-9', 'running', 'new', 10)]));

		expect(named(stage, 'agent-9')).toBeUndefined();
		expect(stage.outOfScene()).toBe(1);
	});
});

import { describe, expect, it, vi, type Mock } from 'vitest';
import { CONTRACT_VERSION } from '../../contract/version';
import type { AgentVisionEvent } from '../../contract/event';
import { projectSession } from '../../domain/project-session';
import type { AgentCall, Session } from '../../domain/session';
import type { FolderGrant } from '../../ports/folder-picker';
import type { LiveFeed, LiveSnapshot, LiveUpdate } from '../../ports/live-feed';
import type { LiveWorkerRequest } from '../../ports/live-worker-protocol';
import { createLiveWorkerFeed, type WorkerLike } from './live-worker-feed';

type Listener = Mock<(update: LiveUpdate) => void>;

interface FakeWorker extends WorkerLike {
	posted: LiveWorkerRequest[];
	terminations: number;
	emit(data: unknown): void;
	fail(): void;
}

interface Config {
	createFails: boolean;
	visibilityFails: boolean;
	failOn: (message: LiveWorkerRequest) => boolean;
}

interface Setup {
	feed: LiveFeed;
	config: Config;
	workers: FakeWorker[];
	order: string[];
	handle: object;
	visibility: { stops: number; watching(): number; fire(): void };
	setVisible(value: boolean): void;
}

const ERROR: LiveUpdate = { status: 'error' };
const TOKENS: { input: number; output: number; cacheRead: number; cacheWrite: number } = {
	input: 1,
	output: 2,
	cacheRead: 3,
	cacheWrite: 4,
};

function fakeWorker(order: string[], config: Config): FakeWorker {
	const worker: FakeWorker = {
		posted: [],
		terminations: 0,
		onmessage: null,
		onerror: null,
		postMessage(message: LiveWorkerRequest): void {
			order.push(`post:${message.type}`);
			worker.posted.push(message);
			if (config.failOn(message)) throw new Error('post failed');
		},
		terminate(): void {
			order.push('terminate');
			worker.terminations += 1;
		},
		emit(data: unknown): void {
			worker.onmessage?.(new MessageEvent('message', { data }));
		},
		fail(): void {
			worker.onerror?.(new ErrorEvent('error'));
		},
	};
	return worker;
}

function setup(): Setup {
	const order: string[] = [];
	const workers: FakeWorker[] = [];
	const handle: object = { name: 'handle' };
	const config: Config = {
		createFails: false,
		visibilityFails: false,
		failOn: (): boolean => false,
	};
	let handlers: (() => void)[] = [];
	let visible: boolean = true;
	const visibility: Setup['visibility'] = {
		stops: 0,
		watching: (): number => handlers.length,
		fire: (): void => {
			for (const handler of [...handlers]) handler();
		},
	};
	const grant: FolderGrant = {
		name: '.claude',
		handle,
		isSameFolder: (): Promise<boolean> => Promise.resolve(true),
		hasAccess: (): Promise<boolean> => Promise.resolve(true),
		isAvailable: (): Promise<boolean> => Promise.resolve(true),
		requestAccess: (): Promise<boolean> => Promise.resolve(true),
		child: (): Promise<null> => Promise.resolve(null),
		open: (): never => {
			throw new Error('not used');
		},
	};
	const feed: LiveFeed = createLiveWorkerFeed({
		grant,
		createWorker: (): WorkerLike => {
			if (config.createFails) throw new Error('create failed');
			const worker: FakeWorker = fakeWorker(order, config);
			workers.push(worker);
			return worker;
		},
		isVisible: (): boolean => visible,
		onVisibilityChange: (listener: () => void): (() => void) => {
			if (config.visibilityFails) throw new Error('watch failed');
			order.push('watch');
			handlers.push(listener);
			return (): void => {
				order.push('unwatch');
				visibility.stops += 1;
				handlers = handlers.filter((item: () => void): boolean => item !== listener);
			};
		},
	});
	return {
		feed,
		config,
		workers,
		order,
		handle,
		visibility,
		setVisible: (value: boolean): void => {
			visible = value;
		},
	};
}

function listener(): Listener {
	return vi.fn<(update: LiveUpdate) => void>();
}

function firstWorker({ workers }: Setup): FakeWorker {
	const [worker] = workers;
	if (worker === undefined) throw new Error('no worker was created');
	return worker;
}

function realSession(): Session {
	const base: { v: typeof CONTRACT_VERSION; source: string; collector: string; session: string } =
		{
			v: CONTRACT_VERSION,
			source: 'claude-code',
			collector: '1.0.0',
			session: 'session-1',
		};
	const events: AgentVisionEvent[] = [
		{
			...base,
			id: 'e1',
			time: '2026-01-01T10:00:00.000Z',
			event: 'session_start',
			reason: 'x',
		},
		{ ...base, id: 'e2', time: '2026-01-01T10:00:01.000Z', event: 'request', auto: true },
		{
			...base,
			id: 'e3',
			time: '2026-01-01T10:00:02.000Z',
			event: 'agent_call',
			toolUseId: 't1',
			agentType: 'backend',
			callerId: null,
			description: 'work',
		},
		{
			...base,
			id: 'e4',
			time: '2026-01-01T10:00:03.000Z',
			event: 'agent_link',
			toolUseId: 't1',
			agentId: 'a1',
			agentType: 'backend',
		},
		{
			...base,
			id: 'e5',
			time: '2026-01-01T10:00:04.000Z',
			event: 'agent_start',
			agentId: 'a1',
			agentType: 'backend',
		},
		{
			...base,
			id: 'e6',
			time: '2026-01-01T10:00:05.000Z',
			event: 'agent_start',
			agentId: 'a2',
			agentType: 'qa',
		},
		{
			...base,
			id: 'e7',
			time: '2026-01-01T10:00:06.000Z',
			event: 'agent_stop',
			agentId: 'a1',
			tokens: TOKENS,
		},
		{
			...base,
			id: 'e8',
			time: '2026-01-01T10:00:07.000Z',
			event: 'agent_stop',
			agentId: 'a2',
			tokens: null,
		},
		{
			...base,
			id: 'e9',
			time: '2026-01-01T10:00:08.000Z',
			event: 'turn_stop',
			tokens: TOKENS,
		},
	];
	const session: Session | null = projectSession(events, new Date('2026-01-01T10:01:00.000Z'));
	if (session === null) throw new Error('expected a session');
	return session;
}

function validCall(): AgentCall {
	return {
		id: 'c1',
		agentType: 'backend',
		callerId: 'orchestrator',
		requestId: 'r1',
		description: 'work',
		startedAt: '2026-01-01T10:00:00.000Z',
		endedAt: '2026-01-01T10:00:05.000Z',
		status: 'done',
		tokens: TOKENS,
	};
}

function validSession(): Session {
	return {
		id: 's1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:00:05.000Z',
		endedAt: '2026-01-01T10:00:06.000Z',
		status: 'ended',
		requests: [{ id: 'r1', time: '2026-01-01T10:00:00.000Z', auto: false }],
		calls: [validCall()],
		orchestratorTokens: TOKENS,
		tokensTotal: TOKENS,
	};
}

function validSnapshot(): LiveSnapshot {
	return { sessions: [validSession()], skippedFiles: 0 };
}

function ready(snapshot: unknown): unknown {
	return { type: 'update', update: { status: 'ready', snapshot } };
}

describe('createLiveWorkerFeed', () => {
	describe('subscribing', () => {
		it('should create one worker and send open and then visibility when the first listener subscribes', () => {
			const context: Setup = setup();

			context.feed.subscribe(listener());

			expect(context.workers).toHaveLength(1);
			expect(firstWorker(context).posted).toEqual([
				{ type: 'open', handle: context.handle },
				{ type: 'visibility', visible: true },
			]);
			expect(context.order).toEqual(['watch', 'post:open', 'post:visibility']);
		});

		it('should send the current visibility when the first listener subscribes while hidden', () => {
			const context: Setup = setup();
			context.setVisible(false);

			context.feed.subscribe(listener());

			expect(firstWorker(context).posted[1]).toEqual({ type: 'visibility', visible: false });
		});

		it('should share one worker and give the last update to the second listener when two subscribe', () => {
			const context: Setup = setup();
			const first: Listener = listener();
			const second: Listener = listener();
			context.feed.subscribe(first);
			const update: LiveUpdate = { status: 'ready', snapshot: validSnapshot() };
			firstWorker(context).emit({ type: 'update', update });

			context.feed.subscribe(second);

			expect(context.workers).toHaveLength(1);
			expect(first).toHaveBeenCalledTimes(1);
			expect(second).toHaveBeenCalledTimes(1);
			expect(second).toHaveBeenCalledWith(update);
		});

		it('should not call the second listener when no update arrived before it subscribed', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener());
			const second: Listener = listener();

			context.feed.subscribe(second);

			expect(second).not.toHaveBeenCalled();
		});

		it('should deliver every update to both listeners when two are subscribed', () => {
			const context: Setup = setup();
			const first: Listener = listener();
			const second: Listener = listener();
			context.feed.subscribe(first);
			context.feed.subscribe(second);

			firstWorker(context).emit(ready(validSnapshot()));

			expect(first).toHaveBeenCalledTimes(1);
			expect(second).toHaveBeenCalledTimes(1);
		});

		it('should post the visibility when the visibility changes', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener());
			context.setVisible(false);
			context.visibility.fire();
			context.setVisible(true);
			context.visibility.fire();

			expect(firstWorker(context).posted.slice(2)).toEqual([
				{ type: 'visibility', visible: false },
				{ type: 'visibility', visible: true },
			]);
		});
	});

	describe('cancelling', () => {
		it('should send close then terminate, release the visibility listener and clear the handlers when the last listener cancels', () => {
			const context: Setup = setup();
			const cancel: () => void = context.feed.subscribe(listener());
			const worker: FakeWorker = firstWorker(context);

			cancel();

			expect(context.order.slice(-3)).toEqual(['unwatch', 'post:close', 'terminate']);
			expect(worker.posted.at(-1)).toEqual({ type: 'close' });
			expect(worker.terminations).toBe(1);
			expect(context.visibility.stops).toBe(1);
			expect(context.visibility.watching()).toBe(0);
			expect(worker.onmessage).toBeNull();
			expect(worker.onerror).toBeNull();
		});

		it('should not end the worker when one of two listeners cancels', () => {
			const context: Setup = setup();
			const first: Listener = listener();
			const second: Listener = listener();
			const cancelFirst: () => void = context.feed.subscribe(first);
			context.feed.subscribe(second);

			cancelFirst();
			firstWorker(context).emit(ready(validSnapshot()));

			expect(firstWorker(context).terminations).toBe(0);
			expect(context.visibility.stops).toBe(0);
			expect(first).not.toHaveBeenCalled();
			expect(second).toHaveBeenCalledTimes(1);
		});

		it('should terminate only once and leave the other listener alone when a cancel is called twice', () => {
			const context: Setup = setup();
			const cancelFirst: () => void = context.feed.subscribe(listener());
			const second: Listener = listener();
			const cancelSecond: () => void = context.feed.subscribe(second);

			cancelFirst();
			cancelFirst();
			firstWorker(context).emit(ready(validSnapshot()));
			cancelSecond();
			cancelSecond();

			expect(second).toHaveBeenCalledTimes(1);
			expect(firstWorker(context).terminations).toBe(1);
			expect(context.visibility.stops).toBe(1);
		});

		it('should not touch a new worker when an old cancel is called after the feed ended', () => {
			const context: Setup = setup();
			const cancelOld: () => void = context.feed.subscribe(listener());
			cancelOld();
			context.feed.subscribe(listener());

			cancelOld();

			expect(context.workers).toHaveLength(2);
			expect(context.workers[1]?.terminations).toBe(0);
			expect(context.workers[1]?.posted.at(-1)).toEqual({
				type: 'visibility',
				visible: true,
			});
		});

		it('should not give a late listener the update of an ended worker when that worker emits after the cancel', () => {
			const context: Setup = setup();
			const cancelOld: () => void = context.feed.subscribe(listener());
			const oldWorker: FakeWorker | undefined = context.workers[0];
			if (oldWorker === undefined) throw new Error('no worker was created');
			const staleHandler: WorkerLike['onmessage'] = oldWorker.onmessage;
			if (staleHandler === null) throw new Error('no handler was set');
			cancelOld();
			const fresh: Listener = listener();
			context.feed.subscribe(fresh);

			staleHandler(new MessageEvent('message', { data: ready(validSnapshot()) }));
			const late: Listener = listener();
			context.feed.subscribe(late);

			expect(context.workers).toHaveLength(2);
			expect(fresh).not.toHaveBeenCalled();
			expect(late).not.toHaveBeenCalled();
		});

		it('should not deliver an error to the new listener when the ended worker raises an error after the cancel', () => {
			const context: Setup = setup();
			const cancelOld: () => void = context.feed.subscribe(listener());
			const oldWorker: FakeWorker | undefined = context.workers[0];
			if (oldWorker === undefined) throw new Error('no worker was created');
			const staleError: WorkerLike['onerror'] = oldWorker.onerror;
			if (staleError === null) throw new Error('no handler was set');
			cancelOld();
			const fresh: Listener = listener();
			context.feed.subscribe(fresh);

			staleError(new ErrorEvent('error'));

			expect(fresh).not.toHaveBeenCalled();
		});

		it('should deliver the update to the new listener and cache it when the active worker emits after a previous worker ended', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener())();
			const fresh: Listener = listener();
			context.feed.subscribe(fresh);
			const snapshot: LiveSnapshot = validSnapshot();

			context.workers[1]?.emit(ready(snapshot));
			const late: Listener = listener();
			context.feed.subscribe(late);

			expect(fresh).toHaveBeenCalledTimes(1);
			expect(fresh).toHaveBeenCalledWith({ status: 'ready', snapshot });
			expect(late).toHaveBeenCalledWith({ status: 'ready', snapshot });
		});

		it('should create a new worker when a listener subscribes after the feed ended', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener())();
			const late: Listener = listener();

			context.feed.subscribe(late);

			expect(context.workers).toHaveLength(2);
			expect(late).not.toHaveBeenCalled();
			expect(context.workers[1]?.posted[0]).toEqual({ type: 'open', handle: context.handle });
		});

		it('should end with two workers and the first terminated when the listener subscribes, cancels and subscribes again', () => {
			const context: Setup = setup();

			context.feed.subscribe(listener())();
			context.feed.subscribe(listener());

			expect(context.workers).toHaveLength(2);
			expect(context.workers[0]?.terminations).toBe(1);
			expect(context.workers[1]?.terminations).toBe(0);
			expect(context.visibility.watching()).toBe(1);
		});
	});

	describe('updates', () => {
		it('should deliver a ready update with a complete snapshot when the worker sends it', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);
			const snapshot: LiveSnapshot = validSnapshot();

			firstWorker(context).emit(ready(snapshot));

			expect(received).toHaveBeenCalledWith({ status: 'ready', snapshot });
		});

		it('should deliver an error update when the worker sends an error update', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);

			firstWorker(context).emit({ type: 'update', update: { status: 'error' } });

			expect(received).toHaveBeenCalledWith(ERROR);
		});

		it('should accept a snapshot produced by the session projection', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);
			const snapshot: LiveSnapshot = { sessions: [realSession()], skippedFiles: 2 };

			firstWorker(context).emit(ready(snapshot));

			expect(received).toHaveBeenCalledWith({ status: 'ready', snapshot });
		});

		it('should accept a snapshot without sessions', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);

			firstWorker(context).emit(ready({ sessions: [], skippedFiles: 0 }));

			expect(received).toHaveBeenCalledWith({
				status: 'ready',
				snapshot: { sessions: [], skippedFiles: 0 },
			});
		});

		it('should accept a null caller and null tokens on a call when the worker sends them', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);
			const session: Session = {
				id: 's1',
				startedAt: '2026-01-01T10:00:00.000Z',
				lastEventAt: '2026-01-01T10:00:00.000Z',
				status: 'active',
				requests: [],
				calls: [
					{
						id: 'c1',
						agentType: 'backend',
						startedAt: '2026-01-01T10:00:00.000Z',
						status: 'running',
					},
					{
						id: 'c2',
						agentType: 'backend',
						callerId: null,
						tokens: null,
						startedAt: '2026-01-01T10:00:00.000Z',
						status: 'no_signal',
					},
				],
				tokensTotal: TOKENS,
			};
			const snapshot: LiveSnapshot = { sessions: [session], skippedFiles: 0 };

			firstWorker(context).emit(ready(snapshot));

			expect(received).toHaveBeenCalledWith({ status: 'ready', snapshot });
		});

		const valid: LiveSnapshot = validSnapshot();
		const session: Session = validSession();
		const call: AgentCall = validCall();

		it.each<[string, unknown]>([
			['null', null],
			['a string', 'update'],
			['a wrong message type', { type: 'other', update: { status: 'error' } }],
			['a missing update', { type: 'update' }],
			['a null update', { type: 'update', update: null }],
			['an unknown status', { type: 'update', update: { status: 'loading' } }],
			['a ready update without snapshot', { type: 'update', update: { status: 'ready' } }],
			['a null snapshot', ready(null)],
			['a snapshot without skipped files', ready({ sessions: [] })],
			['a text skipped files count', ready({ sessions: [], skippedFiles: '1' })],
			['a negative skipped files count', ready({ sessions: [], skippedFiles: -1 })],
			['a fractional skipped files count', ready({ sessions: [], skippedFiles: 1.5 })],
			['a snapshot without sessions', ready({ skippedFiles: 0 })],
			['a session that is not an object', ready({ skippedFiles: 0, sessions: [null] })],
			[
				'a session without id',
				ready({ ...valid, sessions: [{ ...session, id: undefined }] }),
			],
			[
				'a session with an invalid status',
				ready({ ...valid, sessions: [{ ...session, status: 'paused' }] }),
			],
			[
				'a session with a non-text lastEventAt',
				ready({ ...valid, sessions: [{ ...session, lastEventAt: 3 }] }),
			],
			[
				'a session with a non-text endedAt',
				ready({ ...valid, sessions: [{ ...session, endedAt: 3 }] }),
			],
			[
				'a session without requests',
				ready({ ...valid, sessions: [{ ...session, requests: undefined }] }),
			],
			[
				'a session without calls',
				ready({ ...valid, sessions: [{ ...session, calls: 'x' }] }),
			],
			[
				'a session without total tokens',
				ready({ ...valid, sessions: [{ ...session, tokensTotal: undefined }] }),
			],
			[
				'a session with malformed total tokens',
				ready({
					...valid,
					sessions: [{ ...session, tokensTotal: { ...TOKENS, input: '1' } }],
				}),
			],
			[
				'a session with malformed orchestrator tokens',
				ready({
					...valid,
					sessions: [{ ...session, orchestratorTokens: { input: 1 } }],
				}),
			],
			[
				'a call with an invalid status',
				ready({
					...valid,
					sessions: [{ ...session, calls: [{ ...call, status: 'stuck' }] }],
				}),
			],
			['a call that is null', ready({ ...valid, sessions: [{ ...session, calls: [null] }] })],
			[
				'a call without agent type',
				ready({
					...valid,
					sessions: [{ ...session, calls: [{ ...call, agentType: undefined }] }],
				}),
			],
			[
				'a call with a non-text caller',
				ready({ ...valid, sessions: [{ ...session, calls: [{ ...call, callerId: 7 }] }] }),
			],
			[
				'a call with malformed tokens',
				ready({
					...valid,
					sessions: [
						{ ...session, calls: [{ ...call, tokens: { input: 1, output: 1 } }] },
					],
				}),
			],
			[
				'a call with a non-text description',
				ready({
					...valid,
					sessions: [{ ...session, calls: [{ ...call, description: 1 }] }],
				}),
			],
			[
				'a request without auto',
				ready({
					...valid,
					sessions: [{ ...session, requests: [{ id: 'r', time: 't' }] }],
				}),
			],
			[
				'a request with a text auto',
				ready({
					...valid,
					sessions: [{ ...session, requests: [{ id: 'r', time: 't', auto: 'yes' }] }],
				}),
			],
			[
				'a request that is null',
				ready({ ...valid, sessions: [{ ...session, requests: [null] }] }),
			],
			[
				'a session with a non-text startedAt',
				ready({ ...valid, sessions: [{ ...session, startedAt: 3 }] }),
			],
			[
				'a call with a non-text id',
				ready({ ...valid, sessions: [{ ...session, calls: [{ ...call, id: 3 }] }] }),
			],
			[
				'a call with a non-text startedAt',
				ready({ ...valid, sessions: [{ ...session, calls: [{ ...call, startedAt: 3 }] }] }),
			],
			[
				'a call with a non-text requestId',
				ready({ ...valid, sessions: [{ ...session, calls: [{ ...call, requestId: 3 }] }] }),
			],
			[
				'a request with a non-text id',
				ready({
					...valid,
					sessions: [{ ...session, requests: [{ id: 3, time: 't', auto: false }] }],
				}),
			],
			[
				'a request with a non-text time',
				ready({
					...valid,
					sessions: [{ ...session, requests: [{ id: 'r', time: 3, auto: false }] }],
				}),
			],
			[
				'a session with a null endedAt',
				ready({ ...valid, sessions: [{ ...session, endedAt: null }] }),
			],
			[
				'a session with null orchestrator tokens',
				ready({ ...valid, sessions: [{ ...session, orchestratorTokens: null }] }),
			],
		])(
			'should deliver an error update when the worker sends %s',
			(_label: string, data: unknown): void => {
				const context: Setup = setup();
				const received: Listener = listener();
				context.feed.subscribe(received);

				firstWorker(context).emit(data);

				expect(received).toHaveBeenCalledTimes(1);
				expect(received).toHaveBeenCalledWith(ERROR);
			},
		);

		it('should deliver an error update when the worker raises an error event', () => {
			const context: Setup = setup();
			const received: Listener = listener();
			context.feed.subscribe(received);

			firstWorker(context).fail();

			expect(received).toHaveBeenCalledTimes(1);
			expect(received).toHaveBeenCalledWith(ERROR);
		});

		it('should give the cached error to a new listener without creating a worker when the worker already failed', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener());
			firstWorker(context).fail();
			const late: Listener = listener();

			context.feed.subscribe(late);

			expect(context.workers).toHaveLength(1);
			expect(late).toHaveBeenCalledWith(ERROR);
		});

		it('should replace the cached update when a newer update arrives', () => {
			const context: Setup = setup();
			context.feed.subscribe(listener());
			firstWorker(context).fail();
			const snapshot: LiveSnapshot = validSnapshot();
			firstWorker(context).emit(ready(snapshot));
			const late: Listener = listener();

			context.feed.subscribe(late);

			expect(late).toHaveBeenCalledWith({ status: 'ready', snapshot });
		});
	});

	describe('failures', () => {
		it('should deliver one error update, throw nothing and allow a harmless cancel when creating the worker throws', () => {
			const context: Setup = setup();
			context.config.createFails = true;
			const received: Listener = listener();
			let cancel: () => void = (): void => undefined;

			expect((): void => {
				cancel = context.feed.subscribe(received);
			}).not.toThrow();

			expect(received).toHaveBeenCalledTimes(1);
			expect(received).toHaveBeenCalledWith(ERROR);
			expect(cancel).not.toThrow();
			expect(context.workers).toHaveLength(0);
			expect(context.visibility.watching()).toBe(0);
		});

		it('should create a new worker when a listener subscribes after the creation failed', () => {
			const context: Setup = setup();
			context.config.createFails = true;
			context.feed.subscribe(listener());
			context.config.createFails = false;

			context.feed.subscribe(listener());

			expect(context.workers).toHaveLength(1);
			expect(firstWorker(context).posted[0]).toEqual({
				type: 'open',
				handle: context.handle,
			});
		});

		it.each<[string, (message: LiveWorkerRequest) => boolean]>([
			['open', (message: LiveWorkerRequest): boolean => message.type === 'open'],
			['visibility', (message: LiveWorkerRequest): boolean => message.type === 'visibility'],
		])(
			'should clean up and deliver an error update when posting %s throws on start',
			(_label: string, failOn: (message: LiveWorkerRequest) => boolean): void => {
				const context: Setup = setup();
				context.config.failOn = failOn;
				const received: Listener = listener();

				expect((): (() => void) => context.feed.subscribe(received)).not.toThrow();

				const worker: FakeWorker = firstWorker(context);
				expect(received).toHaveBeenCalledTimes(1);
				expect(received).toHaveBeenCalledWith(ERROR);
				expect(worker.terminations).toBe(1);
				expect(worker.onmessage).toBeNull();
				expect(worker.onerror).toBeNull();
				expect(context.visibility.stops).toBe(1);
				expect(context.visibility.watching()).toBe(0);
			},
		);

		it('should start a new worker when a listener subscribes after posting failed on start', () => {
			const context: Setup = setup();
			context.config.failOn = (): boolean => true;
			context.feed.subscribe(listener());
			context.config.failOn = (): boolean => false;

			context.feed.subscribe(listener());

			expect(context.workers).toHaveLength(2);
			expect(context.workers[1]?.terminations).toBe(0);
		});

		it('should terminate the worker and deliver an error update when watching the visibility throws', () => {
			const context: Setup = setup();
			context.config.visibilityFails = true;
			const received: Listener = listener();

			expect((): (() => void) => context.feed.subscribe(received)).not.toThrow();

			const worker: FakeWorker = firstWorker(context);
			expect(received).toHaveBeenCalledTimes(1);
			expect(received).toHaveBeenCalledWith(ERROR);
			expect(worker.terminations).toBe(1);
			expect(worker.posted).toEqual([]);
			expect(worker.onmessage).toBeNull();
			expect(worker.onerror).toBeNull();
		});

		it('should still terminate the worker and throw nothing when posting close throws on cancel', () => {
			const context: Setup = setup();
			const cancel: () => void = context.feed.subscribe(listener());
			context.config.failOn = (message: LiveWorkerRequest): boolean =>
				message.type === 'close';

			expect(cancel).not.toThrow();

			const worker: FakeWorker = firstWorker(context);
			expect(worker.terminations).toBe(1);
			expect(context.visibility.stops).toBe(1);
			expect(worker.onmessage).toBeNull();
		});
	});
});

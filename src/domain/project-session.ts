import type {
	AgentCallEvent,
	AgentLinkEvent,
	AgentStartEvent,
	AgentStopEvent,
	AgentVisionEvent,
	RequestEvent,
	SessionEndEvent,
	SessionStartEvent,
	Tokens,
	TurnStopEvent,
} from '../contract/event';
import {
	DEFAULT_SESSION_LIMITS,
	type AgentCall,
	type Session,
	type SessionLimits,
	type SessionRequest,
	type SessionStatus,
} from './session';
import { sessionWaits, type SessionWaits } from './session-waits';

type EventOf<Name extends AgentVisionEvent['event']> = Extract<AgentVisionEvent, { event: Name }>;

function ofKind<Name extends AgentVisionEvent['event']>(
	events: readonly AgentVisionEvent[],
	name: Name,
): EventOf<Name>[] {
	return events.filter((event: AgentVisionEvent): event is EventOf<Name> => event.event === name);
}

function firstByKey<Item>(
	items: readonly Item[],
	keyOf: (item: Item) => string,
): Map<string, Item> {
	const found: Map<string, Item> = new Map<string, Item>();
	for (const item of items) {
		const key: string = keyOf(item);
		if (!found.has(key)) found.set(key, item);
	}
	return found;
}

interface AgentStarts {
	first: AgentStartEvent;
	latest: AgentStartEvent;
}

function startsByAgent(starts: readonly AgentStartEvent[]): Map<string, AgentStarts> {
	const found: Map<string, AgentStarts> = new Map<string, AgentStarts>();
	for (const start of starts) {
		const first: AgentStartEvent = found.get(start.agentId)?.first ?? start;
		found.set(start.agentId, { first, latest: start });
	}
	return found;
}

function byTimeThenId(first: AgentVisionEvent, second: AgentVisionEvent): number {
	return Date.parse(first.time) - Date.parse(second.time) || (first.id < second.id ? -1 : 1);
}

function findEnd(events: readonly AgentVisionEvent[]): SessionEndEvent | undefined {
	const end: SessionEndEvent | undefined = ofKind(events, 'session_end').at(-1);
	if (end === undefined) return undefined;
	const reopened: boolean = ofKind(events, 'session_start').some(
		(start: SessionStartEvent): boolean => byTimeThenId(start, end) > 0,
	);
	return reopened ? undefined : end;
}

interface CallQueue {
	calls: AgentCallEvent[];
	next: number;
}

function queuesByAgentType(calls: readonly AgentCallEvent[]): Map<string, CallQueue> {
	const queues: Map<string, CallQueue> = new Map<string, CallQueue>();
	for (const call of calls) {
		const queue: CallQueue = queues.get(call.agentType) ?? { calls: [], next: 0 };
		queue.calls.push(call);
		queues.set(call.agentType, queue);
	}
	return queues;
}

function correlate(
	starts: readonly AgentStartEvent[],
	calls: readonly AgentCallEvent[],
	links: ReadonlyMap<string, AgentLinkEvent>,
): Map<string, AgentCallEvent> {
	const pending: Map<string, AgentCallEvent> = firstByKey(
		calls,
		(call: AgentCallEvent): string => call.toolUseId,
	);
	const origins: Map<string, AgentCallEvent> = new Map<string, AgentCallEvent>();
	for (const link of links.values()) {
		const call: AgentCallEvent | undefined = pending.get(link.toolUseId);
		if (call === undefined) continue;
		origins.set(link.agentId, call);
		pending.delete(call.toolUseId);
	}
	const queues: Map<string, CallQueue> = queuesByAgentType([...pending.values()]);
	for (const start of starts) {
		if (links.has(start.agentId)) continue;
		const queue: CallQueue | undefined = queues.get(start.agentType);
		const call: AgentCallEvent | undefined = queue?.calls[queue.next];
		if (queue === undefined || call === undefined) continue;
		if (Date.parse(call.time) > Date.parse(start.time)) continue;
		origins.set(start.agentId, call);
		queue.next += 1;
	}
	return origins;
}

function toCalls(events: readonly AgentVisionEvent[], silent: boolean): AgentCall[] {
	const agents: AgentStarts[] = [...startsByAgent(ofKind(events, 'agent_start')).values()];
	const lastEnd: SessionEndEvent | undefined = ofKind(events, 'session_end').at(-1);
	const stops: Map<string, AgentStopEvent> = new Map<string, AgentStopEvent>(
		ofKind(events, 'agent_stop').map((stop: AgentStopEvent): [string, AgentStopEvent] => [
			stop.agentId,
			stop,
		]),
	);
	const origins: Map<string, AgentCallEvent> = correlate(
		agents.map(({ first }: AgentStarts): AgentStartEvent => first),
		ofKind(events, 'agent_call'),
		firstByKey(ofKind(events, 'agent_link'), (link: AgentLinkEvent): string => link.agentId),
	);

	return agents.map(({ first: start, latest }: AgentStarts): AgentCall => {
		const origin: AgentCallEvent | undefined = origins.get(start.agentId);
		const stop: AgentStopEvent | undefined = stops.get(start.agentId);
		const closingStop: AgentStopEvent | undefined =
			stop !== undefined && byTimeThenId(stop, latest) > 0 ? stop : undefined;
		const interrupted: boolean = lastEnd !== undefined && byTimeThenId(lastEnd, latest) > 0;
		return {
			id: start.agentId,
			agentType: start.agentType,
			callerId: origin?.callerId,
			requestId: origin?.promptId ?? start.promptId,
			description: origin?.description,
			startedAt: start.time,
			endedAt: closingStop?.time,
			status: closingStop ? 'done' : silent || interrupted ? 'no_signal' : 'running',
			tokens: closingStop?.tokens,
		};
	});
}

function toRequests(events: readonly AgentVisionEvent[]): SessionRequest[] {
	const unique: Map<string, RequestEvent> = firstByKey(
		ofKind(events, 'request'),
		(event: RequestEvent): string => event.promptId ?? event.id,
	);
	return [...unique].map(([id, event]: [string, RequestEvent]): SessionRequest => ({
		id,
		time: event.time,
		auto: event.auto,
	}));
}

function sumTokens(reports: readonly (Tokens | null | undefined)[]): Tokens {
	const total: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	for (const report of reports) {
		if (!report) continue;
		total.input += report.input;
		total.output += report.output;
		total.cacheRead += report.cacheRead;
		total.cacheWrite += report.cacheWrite;
	}
	return total;
}

export function projectSession(
	events: readonly AgentVisionEvent[],
	now: Date,
	limits: SessionLimits = DEFAULT_SESSION_LIMITS,
): Session | null {
	const ordered: AgentVisionEvent[] = [
		...firstByKey(events, (event: AgentVisionEvent): string => event.id).values(),
	].sort(byTimeThenId);
	const first: AgentVisionEvent | undefined = ordered[0];
	const last: AgentVisionEvent | undefined = ordered.at(-1);
	if (first === undefined || last === undefined) return null;

	const end: SessionEndEvent | undefined = findEnd(ordered);
	const quietMs: number = now.getTime() - Date.parse(last.time);
	const waits: SessionWaits | undefined = sessionWaits(ordered, now);
	const inactive: boolean = waits === undefined && quietMs >= limits.inactiveMs;
	const status: SessionStatus = end !== undefined ? 'ended' : inactive ? 'inactive' : 'active';
	const awaitingApproval: boolean = waits !== undefined && waits.approvals.length > 0;
	const silent: boolean = !awaitingApproval && quietMs >= limits.noSignalMs;
	const calls: AgentCall[] = toCalls(ordered, status !== 'active' || silent);
	const orchestratorTokens: Tokens | undefined =
		ofKind(ordered, 'turn_stop').findLast(
			(turn: TurnStopEvent): boolean => turn.tokens !== null,
		)?.tokens ?? undefined;

	return {
		id: first.session,
		startedAt: first.time,
		lastEventAt: last.time,
		endedAt: end?.time,
		status,
		requests: toRequests(ordered),
		calls,
		waits,
		orchestratorType: ofKind(ordered, 'session_start').findLast(
			(start: SessionStartEvent): boolean => start.agentType !== undefined,
		)?.agentType,
		orchestratorTokens,
		tokensTotal: sumTokens([
			orchestratorTokens,
			...calls.map((call: AgentCall): Tokens | null | undefined => call.tokens),
		]),
	};
}

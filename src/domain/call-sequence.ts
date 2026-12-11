import { callsByStart, type AgentCall, type Session, type SessionRequest } from './session';

export type RequestKind = 'user' | 'auto' | 'unknown';

export interface SequenceCall {
	call: AgentCall;
	position: number;
	occurrence: number;
	parallelGroup?: number | undefined;
}

export interface SequenceItem {
	requestId?: string | undefined;
	kind: RequestKind;
	number?: number | undefined;
	time: string;
	calls: SequenceCall[];
}

interface Overlap {
	members: string[];
	end: number;
}

function endOf(call: AgentCall): number {
	return call.endedAt === undefined ? Number.POSITIVE_INFINITY : Date.parse(call.endedAt);
}

function parallelKey({ callerId, requestId, status }: AgentCall): string | null {
	if (callerId === undefined || requestId === undefined || status === 'no_signal') return null;
	return JSON.stringify([callerId, requestId]);
}

function parallelGroups(calls: readonly AgentCall[]): Map<string, number> {
	const open: Map<string, Overlap> = new Map<string, Overlap>();
	const overlaps: Overlap[] = [];
	for (const call of calls) {
		const key: string | null = parallelKey(call);
		if (key === null) continue;
		const current: Overlap | undefined = open.get(key);
		if (current && Date.parse(call.startedAt) < current.end) {
			current.members.push(call.id);
			current.end = Math.max(current.end, endOf(call));
		} else {
			const next: Overlap = { members: [call.id], end: endOf(call) };
			open.set(key, next);
			overlaps.push(next);
		}
	}
	return new Map<string, number>(
		overlaps
			.filter(({ members }: Overlap): boolean => members.length > 1)
			.flatMap(({ members }: Overlap, index: number): [string, number][] =>
				members.map((id: string): [string, number] => [id, index + 1]),
			),
	);
}

function toSequenceCalls(calls: readonly AgentCall[]): SequenceCall[] {
	const occurrences: Map<string, number> = new Map<string, number>();
	const groups: Map<string, number> = parallelGroups(calls);
	return calls.map((call: AgentCall, index: number): SequenceCall => {
		const occurrence: number = (occurrences.get(call.agentType) ?? 0) + 1;
		occurrences.set(call.agentType, occurrence);
		return {
			call,
			position: index + 1,
			occurrence,
			parallelGroup: groups.get(call.id),
		};
	});
}

function toRequestItems(requests: readonly SessionRequest[]): SequenceItem[] {
	let userRequests: number = 0;
	return requests.map(({ id, time, auto }: SessionRequest): SequenceItem => ({
		requestId: id,
		kind: auto ? 'auto' : 'user',
		number: auto ? undefined : ++userRequests,
		time,
		calls: [],
	}));
}

export function callSequence(session: Session): SequenceItem[] {
	const items: Map<string | undefined, SequenceItem> = new Map<string | undefined, SequenceItem>(
		toRequestItems(session.requests).map(
			(item: SequenceItem): [string | undefined, SequenceItem] => [item.requestId, item],
		),
	);
	for (const entry of toSequenceCalls(callsByStart(session.calls))) {
		const { requestId, startedAt }: AgentCall = entry.call;
		const item: SequenceItem = items.get(requestId) ?? {
			requestId,
			kind: 'unknown',
			time: startedAt,
			calls: [],
		};
		item.calls.push(entry);
		items.set(requestId, item);
	}
	return [...items.values()].sort(
		(first: SequenceItem, second: SequenceItem): number =>
			Date.parse(first.time) - Date.parse(second.time),
	);
}

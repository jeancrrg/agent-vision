import type { AgentCall, Session } from './session';

export type ActivityKind = 'started' | 'finished';

export interface Activity {
	kind: ActivityKind;
	time: string;
	call: AgentCall;
}

export function sessionActivity(session: Session): Activity[] {
	return session.calls
		.flatMap((call: AgentCall): Activity[] => [
			...(call.status === 'done' && call.endedAt !== undefined
				? [{ kind: 'finished', time: call.endedAt, call } satisfies Activity]
				: []),
			{ kind: 'started', time: call.startedAt, call },
		])
		.sort(
			(first: Activity, second: Activity): number =>
				Date.parse(second.time) - Date.parse(first.time),
		);
}

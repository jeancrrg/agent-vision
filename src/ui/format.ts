import type { SequenceItem } from '../domain/call-sequence';
import { callerOf, type Caller } from '../domain/call-tree';
import { tokenTotal, type AgentCall, type CallStatus, type Session } from '../domain/session';
import { teamRoster, type RosterEntry } from '../domain/team-roster';
import { toAgentColor, type AgentColor } from './kit/agent-avatar/agent-avatar';
import type { BadgeState } from './kit/state-badge/state-badge';
import { texts } from './texts';

const pad = (value: number): string => String(value).padStart(2, '0');

const decimal: Intl.NumberFormat = new Intl.NumberFormat('pt-BR', {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
});

const timeOfDay: Intl.DateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
	hour: '2-digit',
	minute: '2-digit',
});

const timeWithSeconds: Intl.DateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
});

const dayAndMonth: Intl.DateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
	day: '2-digit',
	month: '2-digit',
});

function parts(ms: number): { hours: number; minutes: number; seconds: number } {
	const total: number = Math.floor(ms / 1000);
	return {
		hours: Math.floor(total / 3600),
		minutes: Math.floor((total % 3600) / 60),
		seconds: total % 60,
	};
}

export function formatElapsed(ms: number): string {
	const { hours, minutes, seconds } = parts(ms);
	const clock: string = `${pad(minutes)}:${pad(seconds)}`;
	return hours > 0 ? `${hours}:${clock}` : clock;
}

export function formatDuration(ms: number): string {
	const { hours, minutes, seconds } = parts(ms);
	if (hours > 0) return `${hours}h${pad(minutes)}m`;
	return minutes > 0 ? `${minutes}m${pad(seconds)}s` : `${seconds}s`;
}

export function formatTokens(count: number): string {
	if (count < 1000) return String(count);
	return count < 999_950
		? texts.live.thousands(decimal.format(count / 1000))
		: texts.live.millions(decimal.format(count / 1_000_000));
}

export function formatTime(iso: string): string {
	return timeOfDay.format(new Date(iso));
}

export function formatClock(iso: string): string {
	return timeWithSeconds.format(new Date(iso));
}

export function formatStart(iso: string, now: Date): string {
	const start: Date = new Date(iso);
	return start.toDateString() === now.toDateString()
		? texts.live.today(formatTime(iso))
		: `${dayAndMonth.format(start)} ${formatTime(iso)}`;
}

export function callBadge(status: CallStatus, ms: number): { state: BadgeState; label: string } {
	switch (status) {
		case 'running':
			return { state: 'active', label: `${texts.states.active} · ${formatElapsed(ms)}` };
		case 'done':
			return { state: 'done', label: `${texts.states.done} · ${formatDuration(ms)}` };
		case 'no_signal':
			return { state: 'noSignal', label: texts.states.noSignal };
	}
}

export function requestTitle({ kind, number, time }: SequenceItem): string {
	const names: Record<SequenceItem['kind'], string> = {
		user: texts.live.request(number ?? 0),
		auto: texts.live.autoRequest,
		unknown: texts.live.unknownRequest,
	};
	return `${names[kind]} · ${formatTime(time)}`;
}

export function callTime(status: CallStatus, ms: number): string | undefined {
	switch (status) {
		case 'running':
			return formatElapsed(ms);
		case 'done':
			return formatDuration(ms);
		case 'no_signal':
			return undefined;
	}
}

export function callTokensLabel({ status, tokens }: AgentCall): string | null {
	if (status !== 'done') return null;
	return tokens
		? texts.live.tokens(formatTokens(tokenTotal(tokens)))
		: texts.live.tokensUnavailable;
}

export function orchestratorName(session: Session): string {
	return session.orchestratorType ?? texts.live.orchestrator;
}

export function agentColors(session: Session): ReadonlyMap<string, AgentColor | undefined> {
	return new Map<string, AgentColor | undefined>(
		teamRoster(session).agents.map(
			({ agentType, color }: RosterEntry): [string, AgentColor | undefined] => [
				agentType,
				toAgentColor(color),
			],
		),
	);
}

export function callerLabel(session: Session, call: AgentCall): string {
	const caller: Caller = callerOf(session, call);
	switch (caller.kind) {
		case 'orchestrator':
			return texts.live.calledBy(orchestratorName(session));
		case 'agent':
			return texts.live.calledBy(caller.agentType);
		case 'unknown':
			return texts.live.unknownCaller;
	}
}

export function callerName(session: Session, call: AgentCall): string {
	const caller: Caller = callerOf(session, call);
	switch (caller.kind) {
		case 'orchestrator':
			return texts.live.via(orchestratorName(session));
		case 'agent':
			return texts.live.via(caller.agentType);
		case 'unknown':
			return texts.live.unknownCaller;
	}
}

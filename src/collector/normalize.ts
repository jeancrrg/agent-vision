import {
	INTERRUPT_ORIGINS,
	INTERRUPT_REASONS,
	RUNNING_AGENTS_LIMIT,
	TEXT_LIMIT,
	TURN_ERRORS,
	type WaitKind,
} from '../contract/constants';
import type {
	AgentStopEvent,
	AgentVisionEvent,
	SessionEndEvent,
	SessionStartEvent,
	TurnStopEvent,
} from '../contract/event';
import { COLLECTOR_VERSION, CONTRACT_VERSION } from '../contract/version';
import { CollectorError } from './log';
import { isRecord } from './tokens';

export type HookName =
	| 'SessionStart'
	| 'UserPromptSubmit'
	| 'PreToolUse'
	| 'PostToolUse'
	| 'SubagentStart'
	| 'SubagentStop'
	| 'Stop'
	| 'SessionEnd'
	| 'PermissionRequest'
	| 'PostToolBatch'
	| 'Interrupt'
	| 'StopFailure';

type WithoutTokens<T> = T extends AgentVisionEvent ? Omit<T, 'tokens' | 'tokensPending'> : never;

export type Draft =
	| {
			kind: 'plain';
			event: WithoutTokens<Exclude<AgentVisionEvent, AgentStopEvent | TurnStopEvent>>;
	  }
	| {
			kind: 'tokens';
			event: WithoutTokens<AgentStopEvent | TurnStopEvent>;
			transcript: string | null;
			includeSidechain: boolean;
	  };

export interface Stamp {
	id: string;
	time: string;
}

const HOOKS: ReadonlySet<string> = new Set<HookName>([
	'SessionStart',
	'UserPromptSubmit',
	'PreToolUse',
	'PostToolUse',
	'SubagentStart',
	'SubagentStop',
	'Stop',
	'SessionEnd',
	'PermissionRequest',
	'PostToolBatch',
	'Interrupt',
	'StopFailure',
]);
const SESSION_NAME: RegExp = /^[A-Za-z0-9_-]{1,128}$/;
const DEVICE_NAME: RegExp = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
const DESCRIPTION_LIMIT: number = 200;
const UNSAFE_CHARACTER: RegExp = /[\p{Cc}\p{Zl}\p{Zp}]/u;
const AUTO_PREFIX: string = '<task-notification>';

export function isHookName(value: string | undefined): value is HookName {
	return value !== undefined && HOOKS.has(value);
}

function presentText(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined;
}

function isShortText(value: string): boolean {
	return value.length <= TEXT_LIMIT && !UNSAFE_CHARACTER.test(value);
}

function optionalText(value: unknown): string | undefined {
	const text: string | undefined = presentText(value);
	return text !== undefined && isShortText(text) ? text : undefined;
}

function requiredText(record: Record<string, unknown>, field: string): string {
	const value: string | undefined = presentText(record[field]);
	if (value === undefined) {
		throw new CollectorError(`missing-field:${field}`);
	}
	if (!isShortText(value)) {
		throw new CollectorError(`invalid-field:${field}`);
	}
	return value;
}

function sessionName(value: unknown): string {
	if (typeof value !== 'string' || !SESSION_NAME.test(value) || DEVICE_NAME.test(value)) {
		throw new CollectorError('invalid-session');
	}
	return value;
}

function shortDescription(value: unknown): string {
	const text: string = typeof value === 'string' ? value : '';
	const cut: string = text.slice(0, DESCRIPTION_LIMIT);
	const last: number = cut.charCodeAt(cut.length - 1);
	const splitsPair: boolean = text.length > cut.length && last >= 0xd800 && last <= 0xdbff;
	return splitsPair ? cut.slice(0, -1) : cut;
}

function record(value: unknown): Record<string, unknown> {
	return isRecord(value) ? value : {};
}

function optionalAgentId(payload: Record<string, unknown>): string | null {
	return presentText(payload['agent_id']) === undefined
		? null
		: requiredText(payload, 'agent_id');
}

function listed<Value extends string>(
	values: readonly Value[],
	value: unknown,
	fallback: Value,
): Value {
	return values.find((item: Value): boolean => item === value) ?? fallback;
}

function runningAgents(tasks: unknown): number | undefined {
	if (!Array.isArray(tasks)) {
		return undefined;
	}
	const running: number = tasks.filter(
		(task: unknown): boolean =>
			isRecord(task) && task['type'] === 'subagent' && task['status'] === 'running',
	).length;
	return Math.min(running, RUNNING_AGENTS_LIMIT);
}

function isIgnored(hook: HookName, tool: unknown): boolean {
	switch (hook) {
		case 'PreToolUse':
			return tool !== 'Agent' && tool !== 'AskUserQuestion';
		case 'PostToolUse':
			return tool !== 'Agent';
		case 'PermissionRequest':
			return tool === 'AskUserQuestion';
		default:
			return false;
	}
}

function waitKind(hook: HookName, tool: unknown): WaitKind {
	if (hook === 'PreToolUse') {
		return 'question';
	}
	return tool === 'ExitPlanMode' ? 'plan' : 'permission';
}

export function normalize(hook: HookName, payload: unknown, stamp: Stamp): Draft | null {
	if (!isRecord(payload)) {
		throw new CollectorError('invalid-payload');
	}
	const tool: unknown = payload['tool_name'];
	if (isIgnored(hook, tool)) {
		return null;
	}
	const base: Omit<SessionStartEvent | SessionEndEvent, 'event' | 'reason' | 'model'> = {
		v: CONTRACT_VERSION,
		id: stamp.id,
		time: stamp.time,
		source: 'claude-code',
		collector: COLLECTOR_VERSION,
		session: sessionName(payload['session_id']),
		promptId: optionalText(payload['prompt_id']),
	};
	const input: Record<string, unknown> = record(payload['tool_input']);
	const wait = (): Draft => ({
		kind: 'plain',
		event: {
			...base,
			event: 'wait_start',
			kind: waitKind(hook, tool),
			agentId: optionalAgentId(payload),
		},
	});

	switch (hook) {
		case 'SessionStart':
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'session_start',
					reason: requiredText(payload, 'source'),
					agentType: optionalText(payload['agent_type']),
					model: optionalText(payload['model']),
				},
			};
		case 'UserPromptSubmit': {
			const prompt: unknown = payload['prompt'];
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'request',
					auto: typeof prompt === 'string' && prompt.startsWith(AUTO_PREFIX),
				},
			};
		}
		case 'PreToolUse':
			if (tool === 'AskUserQuestion') {
				return wait();
			}
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'agent_call',
					toolUseId: requiredText(payload, 'tool_use_id'),
					agentType: requiredText(input, 'subagent_type'),
					callerId: optionalAgentId(payload),
					description: shortDescription(input['description']),
					model: optionalText(input['model']),
				},
			};
		case 'PostToolUse': {
			const response: Record<string, unknown> = record(payload['tool_response']);
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'agent_link',
					toolUseId: requiredText(payload, 'tool_use_id'),
					agentId: requiredText(response, 'agentId'),
					agentType: requiredText(input, 'subagent_type'),
					model: optionalText(response['resolvedModel']),
				},
			};
		}
		case 'SubagentStart':
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'agent_start',
					agentId: requiredText(payload, 'agent_id'),
					agentType: requiredText(payload, 'agent_type'),
				},
			};
		case 'SubagentStop':
			return {
				kind: 'tokens',
				event: {
					...base,
					event: 'agent_stop',
					agentId: requiredText(payload, 'agent_id'),
					agentType: optionalText(payload['agent_type']),
				},
				transcript: presentText(payload['agent_transcript_path']) ?? null,
				includeSidechain: true,
			};
		case 'Stop':
			return {
				kind: 'tokens',
				event: {
					...base,
					event: 'turn_stop',
					runningAgents: runningAgents(payload['background_tasks']),
				},
				transcript: presentText(payload['transcript_path']) ?? null,
				includeSidechain: false,
			};
		case 'SessionEnd':
			return {
				kind: 'plain',
				event: { ...base, event: 'session_end', reason: requiredText(payload, 'reason') },
			};
		case 'PermissionRequest':
			return wait();
		case 'PostToolBatch':
			return {
				kind: 'plain',
				event: { ...base, event: 'tool_batch', agentId: optionalAgentId(payload) },
			};
		case 'Interrupt':
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'interrupt',
					origin: listed(INTERRUPT_ORIGINS, payload['source'], 'other'),
					reason: listed(INTERRUPT_REASONS, payload['reason'], 'other'),
				},
			};
		case 'StopFailure':
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'turn_failed',
					error: listed(TURN_ERRORS, payload['error'], 'unknown'),
				},
			};
	}
}

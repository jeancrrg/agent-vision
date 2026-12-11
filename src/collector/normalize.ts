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
	| 'SessionEnd';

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
]);
const SESSION_NAME: RegExp = /^[A-Za-z0-9_-]{1,128}$/;
const DEVICE_NAME: RegExp = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
const DESCRIPTION_LIMIT: number = 200;
const TEXT_LIMIT: number = 128;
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

export function normalize(hook: HookName, payload: unknown, stamp: Stamp): Draft | null {
	if (!isRecord(payload)) {
		throw new CollectorError('invalid-payload');
	}
	const isToolHook: boolean = hook === 'PreToolUse' || hook === 'PostToolUse';
	if (isToolHook && payload['tool_name'] !== 'Agent') {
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

	switch (hook) {
		case 'SessionStart':
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'session_start',
					reason: requiredText(payload, 'source'),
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
			return {
				kind: 'plain',
				event: {
					...base,
					event: 'agent_call',
					toolUseId: requiredText(payload, 'tool_use_id'),
					agentType: requiredText(input, 'subagent_type'),
					callerId:
						presentText(payload['agent_id']) === undefined
							? null
							: requiredText(payload, 'agent_id'),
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
				event: { ...base, event: 'turn_stop' },
				transcript: presentText(payload['transcript_path']) ?? null,
				includeSidechain: false,
			};
		case 'SessionEnd':
			return {
				kind: 'plain',
				event: { ...base, event: 'session_end', reason: requiredText(payload, 'reason') },
			};
	}
}

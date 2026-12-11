import { z } from 'zod';
import { CONTRACT_VERSION, type ContractVersion } from './version';

export interface Tokens {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
}

interface EventBase {
	v: ContractVersion;
	id: string;
	time: string;
	source: string;
	collector: string;
	session: string;
	promptId?: string | undefined;
	model?: string | undefined;
}

interface TokenReport {
	tokens: Tokens | null;
	tokensPending?: boolean | undefined;
}

export interface SessionStartEvent extends EventBase {
	event: 'session_start';
	reason: string;
}

export interface RequestEvent extends EventBase {
	event: 'request';
	auto: boolean;
}

export interface AgentCallEvent extends EventBase {
	event: 'agent_call';
	toolUseId: string;
	agentType: string;
	callerId: string | null;
	description: string;
}

export interface AgentLinkEvent extends EventBase {
	event: 'agent_link';
	toolUseId: string;
	agentId: string;
	agentType: string;
}

export interface AgentStartEvent extends EventBase {
	event: 'agent_start';
	agentId: string;
	agentType: string;
}

export interface AgentStopEvent extends EventBase, TokenReport {
	event: 'agent_stop';
	agentId: string;
	agentType?: string | undefined;
}

export interface TurnStopEvent extends EventBase, TokenReport {
	event: 'turn_stop';
}

export interface SessionEndEvent extends EventBase {
	event: 'session_end';
	reason: string;
}

export type AgentVisionEvent =
	| SessionStartEvent
	| RequestEvent
	| AgentCallEvent
	| AgentLinkEvent
	| AgentStartEvent
	| AgentStopEvent
	| TurnStopEvent
	| SessionEndEvent;

interface BaseShape {
	v: z.ZodLiteral<ContractVersion>;
	id: z.ZodULID;
	time: z.ZodISODateTime;
	source: z.ZodString;
	collector: z.ZodString;
	session: z.ZodString;
	promptId: z.ZodOptional<z.ZodString>;
	model: z.ZodOptional<z.ZodString>;
}

interface TokenShape {
	tokens: z.ZodNullable<z.ZodType<Tokens>>;
	tokensPending: z.ZodOptional<z.ZodBoolean>;
}

const DESCRIPTION_LIMIT: number = 200;
const SEMANTIC_VERSION: RegExp = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const text: z.ZodString = z.string().min(1);
const count: z.ZodNumber = z.int().nonnegative();

const baseShape: BaseShape = {
	v: z.literal(CONTRACT_VERSION),
	id: z.ulid(),
	time: z.iso.datetime(),
	source: text,
	collector: z.string().regex(SEMANTIC_VERSION),
	session: text,
	promptId: text.optional(),
	model: text.optional(),
};

const tokenShape: TokenShape = {
	tokens: z
		.object({ input: count, output: count, cacheRead: count, cacheWrite: count })
		.nullable(),
	tokensPending: z.boolean().optional(),
};

export const eventSchema: z.ZodType<AgentVisionEvent> = z
	.discriminatedUnion('event', [
		z.object({ ...baseShape, event: z.literal('session_start'), reason: text }),
		z.object({ ...baseShape, event: z.literal('request'), auto: z.boolean() }),
		z.object({
			...baseShape,
			event: z.literal('agent_call'),
			toolUseId: text,
			agentType: text,
			callerId: text.nullable(),
			description: z.string().max(DESCRIPTION_LIMIT),
		}),
		z.object({
			...baseShape,
			event: z.literal('agent_link'),
			toolUseId: text,
			agentId: text,
			agentType: text,
		}),
		z.object({ ...baseShape, event: z.literal('agent_start'), agentId: text, agentType: text }),
		z.object({
			...baseShape,
			...tokenShape,
			event: z.literal('agent_stop'),
			agentId: text,
			agentType: text.optional(),
		}),
		z.object({ ...baseShape, ...tokenShape, event: z.literal('turn_stop') }),
		z.object({ ...baseShape, event: z.literal('session_end'), reason: text }),
	])
	.refine(
		(event: AgentVisionEvent): boolean =>
			!('tokensPending' in event && event.tokensPending === true && event.tokens !== null),
	);

export function eventJsonSchema(): z.core.JSONSchema.BaseSchema {
	return z.toJSONSchema(eventSchema, { io: 'input' });
}

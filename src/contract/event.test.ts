import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eventJsonSchema, eventSchema } from './';

type Sample = Record<string, unknown>;

const base: Sample = {
	v: 1,
	id: '01JF3K8Z6Q4W2N7M5T9R1B3C8D',
	time: '2026-12-10T14:03:22.118Z',
	source: 'claude-code',
	collector: '1.0.0',
	session: '4ba0c1',
};

const tokens: Sample = { input: 1200, output: 3400, cacheRead: 68000, cacheWrite: 900 };

const samples: Record<string, Sample> = {
	session_start: { ...base, event: 'session_start', reason: 'startup' },
	request: { ...base, event: 'request', auto: false, promptId: 'p1' },
	agent_call: {
		...base,
		event: 'agent_call',
		toolUseId: 't1',
		agentType: 'alpha',
		callerId: null,
		description: 'Criar endpoint de pedidos',
		model: 'sonnet',
	},
	agent_link: {
		...base,
		event: 'agent_link',
		toolUseId: 't1',
		agentId: 'a1',
		agentType: 'alpha',
	},
	agent_start: { ...base, event: 'agent_start', agentId: 'a1', agentType: 'alpha' },
	agent_stop: { ...base, event: 'agent_stop', agentId: 'a1', agentType: 'alpha', tokens },
	turn_stop: { ...base, event: 'turn_stop', tokens },
	session_end: { ...base, event: 'session_end', reason: 'clear' },
};

function accepts(value: unknown): boolean {
	return eventSchema.safeParse(value).success;
}

function without(sample: Sample | undefined, key: string): Sample {
	return Object.fromEntries(
		Object.entries(sample ?? {}).filter(([name]: [string, unknown]): boolean => name !== key),
	);
}

describe('eventSchema', () => {
	it.each(Object.entries(samples))(
		'should keep every field when parsing %s',
		(_name: string, sample: Sample): void => {
			expect(eventSchema.parse(sample)).toEqual(sample);
		},
	);

	it.each(['v', 'id', 'time', 'source', 'collector', 'session', 'event'])(
		'should reject an event when the common field %s is missing',
		(key: string): void => {
			expect(accepts(without(samples['agent_start'], key))).toBe(false);
		},
	);

	it.each([
		['session_start', 'reason'],
		['session_end', 'reason'],
		['request', 'auto'],
		['agent_call', 'toolUseId'],
		['agent_call', 'agentType'],
		['agent_call', 'callerId'],
		['agent_call', 'description'],
		['agent_link', 'toolUseId'],
		['agent_link', 'agentId'],
		['agent_link', 'agentType'],
		['agent_start', 'agentId'],
		['agent_start', 'agentType'],
		['agent_stop', 'agentId'],
		['agent_stop', 'tokens'],
		['turn_stop', 'tokens'],
	])('should reject %s when %s is missing', (name: string, key: string): void => {
		expect(accepts(without(samples[name], key))).toBe(false);
	});

	it('should accept agent_stop when the agent type is missing', () => {
		expect(accepts(without(samples['agent_stop'], 'agentType'))).toBe(true);
	});

	it('should reject an event when the agent type is empty', () => {
		expect(accepts({ ...samples['agent_start'], agentType: '' })).toBe(false);
	});

	it('should reject the description when it exceeds 200 characters', () => {
		expect(accepts({ ...samples['agent_call'], description: 'a'.repeat(200) })).toBe(true);
		expect(accepts({ ...samples['agent_call'], description: 'a'.repeat(201) })).toBe(false);
	});

	it.each([
		['v', 2],
		['id', 'nao-e-ulid'],
		['time', '2026-12-10T11:03:22-03:00'],
		['collector', 'um'],
		['event', 'outro'],
	])('should reject an event when %s is invalid', (key: string, value: unknown): void => {
		expect(accepts({ ...samples['agent_start'], [key]: value })).toBe(false);
	});

	it('should discard unknown fields when parsing an event', () => {
		expect(eventSchema.parse({ ...samples['request'], novo: 'x' })).toEqual(samples['request']);
	});
});

describe('eventSchema tokens', () => {
	it.each(['agent_stop', 'turn_stop'])(
		'should accept %s when the token count is pending',
		(name: string): void => {
			const pending: Sample = { ...samples[name], tokens: null, tokensPending: true };

			expect(eventSchema.parse(pending)).toEqual(pending);
		},
	);

	it('should reject an event when a pending count comes with a token total', () => {
		expect(accepts({ ...samples['agent_stop'], tokensPending: true })).toBe(false);
	});

	it.each([-1, 1.5])('should reject the token total when it is %s', (input: number): void => {
		expect(accepts({ ...samples['turn_stop'], tokens: { ...tokens, input } })).toBe(false);
	});
});

describe('eventJsonSchema', () => {
	it('should match the published JSON Schema file', () => {
		const published: unknown = JSON.parse(
			readFileSync(join(import.meta.dirname, 'event.schema.json'), 'utf8'),
		);

		expect(published).toEqual(eventJsonSchema());
	});
});

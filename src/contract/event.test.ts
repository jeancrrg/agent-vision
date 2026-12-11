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

describe('US-12: eventos do contrato v1', () => {
	it.each(Object.entries(samples))(
		'aceita %s sem descartar campo',
		(_name: string, sample: Sample): void => {
			expect(eventSchema.parse(sample)).toEqual(sample);
		},
	);

	it.each(['v', 'id', 'time', 'source', 'collector', 'session', 'event'])(
		'exige o campo comum %s',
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
	])('recusa %s sem %s', (name: string, key: string): void => {
		expect(accepts(without(samples[name], key))).toBe(false);
	});

	it('aceita agent_stop sem tipo de agente, para o app descartar depois (RN-04)', () => {
		expect(accepts(without(samples['agent_stop'], 'agentType'))).toBe(true);
	});

	it('recusa tipo de agente vazio', () => {
		expect(accepts({ ...samples['agent_start'], agentType: '' })).toBe(false);
	});

	it('limita a descrição a 200 caracteres (RN-07)', () => {
		expect(accepts({ ...samples['agent_call'], description: 'a'.repeat(200) })).toBe(true);
		expect(accepts({ ...samples['agent_call'], description: 'a'.repeat(201) })).toBe(false);
	});

	it.each([
		['v', 2],
		['id', 'nao-e-ulid'],
		['time', '2026-12-10T11:03:22-03:00'],
		['collector', 'um'],
		['event', 'outro'],
	])('recusa %s inválido', (key: string, value: unknown): void => {
		expect(accepts({ ...samples['agent_start'], [key]: value })).toBe(false);
	});

	it('descarta na leitura o campo desconhecido, sem recusar o evento (ADR-004)', () => {
		expect(eventSchema.parse({ ...samples['request'], novo: 'x' })).toEqual(samples['request']);
	});
});

describe('US-13: tokens no contrato', () => {
	it.each(['agent_stop', 'turn_stop'])(
		'aceita %s com cálculo não concluído',
		(name: string): void => {
			const pending: Sample = { ...samples[name], tokens: null, tokensPending: true };

			expect(eventSchema.parse(pending)).toEqual(pending);
		},
	);

	it('recusa cálculo pendente junto com total de tokens', () => {
		expect(accepts({ ...samples['agent_stop'], tokensPending: true })).toBe(false);
	});

	it.each([-1, 1.5])('recusa total de tokens %s', (input: number): void => {
		expect(accepts({ ...samples['turn_stop'], tokens: { ...tokens, input } })).toBe(false);
	});
});

describe('US-12: JSON Schema do contrato', () => {
	it('está em dia com o schema do código', () => {
		const published: unknown = JSON.parse(
			readFileSync(join(import.meta.dirname, 'event.schema.json'), 'utf8'),
		);

		expect(published).toEqual(eventJsonSchema());
	});
});

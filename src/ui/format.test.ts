import { describe, expect, it } from 'vitest';
import type { AgentCall } from '../domain/session';
import {
	callBadge,
	callTokensLabel,
	formatDuration,
	formatElapsed,
	formatStart,
	formatTime,
	formatTokens,
} from './format';

const base: AgentCall = {
	id: '1',
	agentType: 'alpha',
	startedAt: '2026-01-01T10:00:00.000Z',
	status: 'done',
};

describe('formatElapsed', () => {
	it.each([
		[0, '00:00'],
		[65_999, '01:05'],
		[3_725_000, '1:02:05'],
	])('should format %i milliseconds as %s', (ms: number, expected: string) => {
		expect(formatElapsed(ms)).toBe(expected);
	});
});

describe('formatDuration', () => {
	it.each([
		[45_000, '45s'],
		[108_000, '1m48s'],
		[3_900_000, '1h05m'],
	])('should format %i milliseconds as %s', (ms: number, expected: string) => {
		expect(formatDuration(ms)).toBe(expected);
	});
});

describe('formatTokens', () => {
	it.each([
		[0, '0'],
		[999, '999'],
		[1000, '1,0 mil'],
		[38_600, '38,6 mil'],
		[999_949, '999,9 mil'],
		[999_950, '1,0 mi'],
		[12_340_000, '12,3 mi'],
	])('should format %i as %s', (count: number, expected: string) => {
		expect(formatTokens(count)).toBe(expected);
	});
});

describe('formatStart', () => {
	const now: Date = new Date(2026, 0, 2, 15, 0);

	it('should say today when the session started on the same day', () => {
		const iso: string = new Date(2026, 0, 2, 9, 5).toISOString();

		expect(formatStart(iso, now)).toBe(`hoje ${formatTime(iso)}`);
	});

	it('should show day and month when the session started on another day', () => {
		const iso: string = new Date(2026, 0, 1, 23, 50).toISOString();

		expect(formatStart(iso, now)).toBe('01/01 23:50');
	});
});

describe('callBadge', () => {
	it('should pair each status with its state and text', () => {
		expect(callBadge('running', 61_000)).toEqual({ state: 'active', label: 'Ativo · 01:01' });
		expect(callBadge('done', 61_000)).toEqual({ state: 'done', label: 'Concluído · 1m01s' });
		expect(callBadge('no_signal', 61_000)).toEqual({ state: 'noSignal', label: 'Sem sinal' });
	});
});

describe('callTokensLabel', () => {
	it('should show the total when a finished call has tokens', () => {
		const tokens: AgentCall['tokens'] = {
			input: 1000,
			output: 500,
			cacheRead: 0,
			cacheWrite: 0,
		};

		expect(callTokensLabel({ ...base, tokens })).toBe('1,5 mil tokens');
	});

	it.each([null, undefined])(
		'should say tokens are unavailable when a finished call has %s tokens',
		(tokens: null | undefined) => {
			expect(callTokensLabel({ ...base, tokens })).toBe('tokens indisponíveis');
		},
	);

	it.each(['running', 'no_signal'] as const)(
		'should show nothing when the call is %s',
		(status: 'running' | 'no_signal') => {
			expect(callTokensLabel({ ...base, status })).toBeNull();
		},
	);
});

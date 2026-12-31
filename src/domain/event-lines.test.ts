import { describe, expect, it } from 'vitest';
import type { AgentVisionEvent } from '../contract/event';
import { readEventLines, type EventLines } from './event-lines';

const BASE: Record<string, unknown> = {
	v: 1,
	id: '01ARZ3NDEKTSV4RRFFQ69G0001',
	time: '2026-01-01T10:00:00.000Z',
	source: 'claude-code',
	collector: '1.0.0',
	session: 'session-1',
};

const FIRST: Record<string, unknown> = { ...BASE, event: 'session_start', reason: 'startup' };

const SECOND: Record<string, unknown> = {
	...BASE,
	id: '01ARZ3NDEKTSV4RRFFQ69G0002',
	event: 'agent_call',
	toolUseId: 'tool-1',
	agentType: 'backend',
	callerId: null,
	description: 'revisão 𝄞',
};

function encode(text: string): Uint8Array {
	return new TextEncoder().encode(text);
}

function line(value: unknown): string {
	return `${JSON.stringify(value)}\n`;
}

function join(...parts: Uint8Array[]): Uint8Array {
	return new Uint8Array(parts.flatMap((part: Uint8Array): number[] => [...part]));
}

describe('readEventLines', () => {
	it('should return nothing when there are no bytes', () => {
		const result: EventLines = readEventLines(new Uint8Array());

		expect(result.events).toEqual([]);
		expect(result.rest).toHaveLength(0);
		expect(result.invalidLines).toBe(0);
		expect(result.newerVersionLines).toBe(0);
	});

	it('should read every terminated line in file order', () => {
		const result: EventLines = readEventLines(encode(line(FIRST) + line(SECOND)));

		expect(result.events).toEqual([FIRST, SECOND]);
		expect(result.rest).toHaveLength(0);
		expect(result.invalidLines).toBe(0);
	});

	it('should keep an unterminated last line as rest without counting it', () => {
		const partial: string = JSON.stringify(SECOND).slice(0, 20);

		const result: EventLines = readEventLines(encode(line(FIRST) + partial));

		expect(result.events).toEqual([FIRST]);
		expect([...result.rest]).toEqual([...encode(partial)]);
		expect(result.invalidLines).toBe(0);
	});

	it('should wait for the line feed even when the last line is already a whole event', () => {
		const result: EventLines = readEventLines(encode(JSON.stringify(FIRST)));

		expect(result.events).toEqual([]);
		expect([...result.rest]).toEqual([...encode(JSON.stringify(FIRST))]);
	});

	it.each<[string, string, number]>([
		['two-byte', 'ã', 1],
		['four-byte', '𝄞', 1],
		['four-byte', '𝄞', 2],
		['four-byte', '𝄞', 3],
	])(
		'should rebuild a line cut inside a %s character (%s after %i bytes)',
		(_: string, character: string, offset: number) => {
			const bytes: Uint8Array = encode(line(SECOND));
			const text: string = line(SECOND);
			const cut: number = encode(text.slice(0, text.indexOf(character))).length + offset;

			const first: EventLines = readEventLines(bytes.slice(0, cut));
			const second: EventLines = readEventLines(join(first.rest, bytes.slice(cut)));

			expect(first.events).toEqual([]);
			expect(first.invalidLines).toBe(0);
			expect(second.events).toEqual([SECOND]);
			expect(second.invalidLines).toBe(0);
			expect(second.rest).toHaveLength(0);
		},
	);

	it('should keep the rest unchanged when the read buffer is reused', () => {
		const bytes: Uint8Array = encode('{"v":1');

		const result: EventLines = readEventLines(bytes);
		bytes.fill(0);

		expect([...result.rest]).toEqual([...encode('{"v":1')]);
	});

	it('should ignore blank lines', () => {
		const result: EventLines = readEventLines(encode(`\n  \n\r\n\t\n${line(FIRST)}\n`));

		expect(result.events).toEqual([FIRST]);
		expect(result.invalidLines).toBe(0);
	});

	it('should read a line ending with carriage return and line feed', () => {
		const result: EventLines = readEventLines(encode(`${JSON.stringify(FIRST)}\r\n`));

		expect(result.events).toEqual([FIRST]);
	});

	it.each<[string, unknown]>([
		['with the version 1 shape', { ...FIRST, v: 2 }],
		['with an unknown shape', { v: 2, kind: 'something else' }],
		['with a much higher version', { v: 99 }],
	])('should count a line of a newer version %s apart', (_: string, value: unknown) => {
		const result: EventLines = readEventLines(encode(line(value) + line(SECOND)));

		expect(result.newerVersionLines).toBe(1);
		expect(result.invalidLines).toBe(0);
		expect(result.events).toEqual([SECOND]);
	});

	it.each<[string, string]>([
		['truncated JSON', '{"v":1,'],
		['plain text', 'not json'],
		['a null value', 'null'],
		['a number', '2'],
		['a string', '"v"'],
		['an array', '[]'],
		['an object without version', '{}'],
		['an older version', JSON.stringify({ ...FIRST, v: 0 })],
		['a version written as text', JSON.stringify({ ...FIRST, v: '2' })],
		['an unknown event', JSON.stringify({ ...FIRST, event: 'unknown' })],
		['a missing required field', JSON.stringify({ ...BASE, event: 'session_start' })],
		['an invalid id', JSON.stringify({ ...FIRST, id: 'abc' })],
		[
			'pending tokens together with a value',
			JSON.stringify({
				...BASE,
				event: 'turn_stop',
				tokens: { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 },
				tokensPending: true,
			}),
		],
	])(
		'should count %s as an invalid line and keep reading the others',
		(_: string, content: string) => {
			const result: EventLines = readEventLines(
				encode(`${line(FIRST)}${content}\n${line(SECOND)}`),
			);

			expect(result.events).toEqual([FIRST, SECOND]);
			expect(result.invalidLines).toBe(1);
			expect(result.newerVersionLines).toBe(0);
		},
	);

	it('should reject a line that is not valid UTF-8 instead of replacing the bytes', () => {
		const text: string = JSON.stringify({ ...SECOND, description: '#' });
		const corrupted: Uint8Array = encode(`${text}\n`);
		corrupted[corrupted.indexOf('#'.charCodeAt(0))] = 0xff;

		const result: EventLines = readEventLines(
			join(encode(line(FIRST)), corrupted, encode(line(SECOND))),
		);

		expect(result.events).toEqual([FIRST, SECOND]);
		expect(result.invalidLines).toBe(1);
	});

	it('should count each rejected line', () => {
		const result: EventLines = readEventLines(
			encode(`x\ny\n${line({ v: 2 })}${line({ v: 3 })}`),
		);

		expect(result.invalidLines).toBe(2);
		expect(result.newerVersionLines).toBe(2);
		expect(result.events).toEqual([]);
	});

	it.each<[number, number, number]>([
		[4095, 1, 0],
		[4096, 0, 1],
		[4097, 0, 1],
	])(
		'should apply the line limit to a line of %i bytes with its line feed',
		(size: number, events: number, invalid: number) => {
			const text: string = JSON.stringify(FIRST);
			const padded: string = `${text}${' '.repeat(size - 1 - text.length)}\n`;

			const result: EventLines = readEventLines(encode(padded));

			expect(result.events).toHaveLength(events);
			expect(result.invalidLines).toBe(invalid);
		},
	);

	it('should drop the fields outside the contract from a valid line', () => {
		const result: EventLines = readEventLines(
			encode(line({ ...FIRST, prompt: 'secret text' })),
		);

		const events: AgentVisionEvent[] = result.events;
		expect(events).toEqual([FIRST]);
		expect(events[0]).not.toHaveProperty('prompt');
	});
});

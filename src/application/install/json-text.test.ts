import { describe, expect, it } from 'vitest';
import { JsonTextError, lineAt, parseJsonText, type JsonNode } from './json-text';

function failureLine(text: string): number {
	try {
		parseJsonText(text);
	} catch (error: unknown) {
		if (error instanceof JsonTextError) return lineAt(text, error.position);
		throw error;
	}
	throw new Error('o texto foi aceito');
}

describe('parseJsonText', (): void => {
	it('should skip a leading byte order mark keeping positions relative to the text', (): void => {
		const text: string = '\uFEFF{"a": 1}';
		const root: JsonNode = parseJsonText(text);

		expect(text.slice(root.start, root.end)).toBe('{"a": 1}');
	});

	it.each(['\uFEFF\uFEFF{}', ' \uFEFF{}', '{\uFEFF}', '{}\uFEFF', '\uFEFF'])(
		'should reject a byte order mark when it is not the single leading one: %j',
		(text: string): void => {
			expect(() => parseJsonText(text)).toThrow(JsonTextError);
		},
	);

	it('should return the source span of each node', (): void => {
		const text: string = ' {"a": [1, "b\\"c", true, null, -2.5e3]} ';
		const root: JsonNode = parseJsonText(text);
		expect(root.type).toBe('object');
		expect(text.slice(root.start, root.end)).toBe(text.trim());
		if (root.type !== 'object') return;
		const list: JsonNode | undefined = root.members[0]?.value;
		expect(list?.type).toBe('array');
		if (list?.type !== 'array') return;
		expect(list.items.map((item: JsonNode) => text.slice(item.start, item.end))).toEqual([
			'1',
			'"b\\"c"',
			'true',
			'null',
			'-2.5e3',
		]);
	});

	it.each([
		['{\n\t"a": 1,\n}', 3],
		['{\n\t"a": 1\n\t"b": 2\n}', 3],
		['{\r\n\t// nota\r\n}', 2],
		['{\n\t"a": "sem fim\n}', 2],
		['{\n\t"a": 01\n}', 2],
		['{}\nx', 2],
		['{\n\t"a": "\\q"\n}', 2],
		['[1,\n2', 2],
	])('should reject %j pointing at line %i', (text: string, line: number): void => {
		expect(failureLine(text)).toBe(line);
	});
});

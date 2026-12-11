interface JsonSpan {
	start: number;
	end: number;
}

export interface JsonMember extends JsonSpan {
	key: string;
	value: JsonNode;
}

export interface JsonObjectNode extends JsonSpan {
	type: 'object';
	members: JsonMember[];
}

export interface JsonArrayNode extends JsonSpan {
	type: 'array';
	items: JsonNode[];
}

export interface JsonScalarNode extends JsonSpan {
	type: 'scalar';
	value: unknown;
}

export type JsonNode = JsonObjectNode | JsonArrayNode | JsonScalarNode;

export interface NewEntry {
	key?: string;
	value: unknown;
}

export class JsonTextError extends Error {
	readonly position: number;

	constructor(position: number) {
		super('JSON inválido');
		this.position = position;
	}
}

export const BYTE_ORDER_MARK: string = '\uFEFF';

const SPACE: RegExp = /[ \t\r\n]*/y;
const SCALAR: RegExp = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

export function parseJsonText(text: string): JsonNode {
	let position: number = text.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK.length : 0;

	function skipSpace(): void {
		SPACE.lastIndex = position;
		SPACE.exec(text);
		position = SPACE.lastIndex;
	}

	function take(character: string): boolean {
		skipSpace();
		if (text[position] !== character) return false;
		position += 1;
		return true;
	}

	function expect(character: string): void {
		if (!take(character)) throw new JsonTextError(position);
	}

	function decode(start: number): unknown {
		try {
			return JSON.parse(text.slice(start, position));
		} catch {
			throw new JsonTextError(start);
		}
	}

	function readString(): string {
		skipSpace();
		const start: number = position;
		expect('"');
		while (position < text.length && text[position] !== '"' && text[position] !== '\n') {
			position += text[position] === '\\' ? 2 : 1;
		}
		if (text[position] !== '"') throw new JsonTextError(start);
		position += 1;
		return String(decode(start));
	}

	function readList<T>(close: string, readEntry: () => T): T[] {
		const entries: T[] = [];
		if (take(close)) return entries;
		do entries.push(readEntry());
		while (take(','));
		expect(close);
		return entries;
	}

	function readMember(): JsonMember {
		skipSpace();
		const start: number = position;
		const key: string = readString();
		expect(':');
		const value: JsonNode = readValue();
		return { key, value, start, end: value.end };
	}

	function readValue(): JsonNode {
		skipSpace();
		const start: number = position;
		if (take('{')) {
			const members: JsonMember[] = readList('}', readMember);
			return { type: 'object', members, start, end: position };
		}
		if (take('[')) {
			const items: JsonNode[] = readList(']', readValue);
			return { type: 'array', items, start, end: position };
		}
		if (text[position] === '"') {
			const value: string = readString();
			return { type: 'scalar', value, start, end: position };
		}
		SCALAR.lastIndex = position;
		if (!SCALAR.test(text)) throw new JsonTextError(position);
		position = SCALAR.lastIndex;
		return { type: 'scalar', value: decode(start), start, end: position };
	}

	const root: JsonNode = readValue();
	skipSpace();
	if (position < text.length) throw new JsonTextError(position);
	return root;
}

export function lineAt(text: string, position: number): number {
	return text.slice(0, position).split('\n').length;
}

export function toValue(node: JsonNode): unknown {
	if (node.type === 'scalar') return node.value;
	if (node.type === 'array') return node.items.map(toValue);
	return Object.fromEntries(
		node.members.map((member: JsonMember) => [member.key, toValue(member.value)]),
	);
}

export function memberOf(node: JsonObjectNode, key: string): JsonMember | undefined {
	return node.members.findLast((member: JsonMember) => member.key === key);
}

function childrenOf(container: JsonObjectNode | JsonArrayNode): JsonSpan[] {
	return container.type === 'object' ? container.members : container.items;
}

function indentAt(text: string, position: number): string {
	const lineStart: number = text.lastIndexOf('\n', position) + 1;
	return /^[ \t]*/.exec(text.slice(lineStart, position))?.[0] ?? '';
}

export function insertAtStart(
	text: string,
	container: JsonObjectNode | JsonArrayNode,
	entries: NewEntry[],
): string {
	const eol: string = text.includes('\r\n') ? '\r\n' : '\n';
	const unit: string = /\n([ \t]+)\S/.exec(text)?.[1] ?? '\t';
	const outer: string = indentAt(text, container.start);
	const inner: string = outer + unit;
	const rendered: string = entries
		.map(({ key, value }: NewEntry) => {
			const prefix: string = key === undefined ? '' : `${JSON.stringify(key)}: `;
			return `${eol}${inner}${prefix}${JSON.stringify(value, null, unit).replaceAll('\n', `${eol}${inner}`)}`;
		})
		.join(',');
	const open: number = container.start + 1;
	if (childrenOf(container).length > 0) {
		return `${text.slice(0, open)}${rendered},${text.slice(open)}`;
	}
	return `${text.slice(0, open)}${rendered}${eol}${outer}${text.slice(container.end - 1)}`;
}

export function removeChild(
	text: string,
	container: JsonObjectNode | JsonArrayNode,
	index: number,
): string {
	const children: JsonSpan[] = childrenOf(container);
	const target: JsonSpan = children[index]!;
	const previous: JsonSpan | undefined = children[index - 1];
	const open: number = container.start + 1;
	let from: number = open;
	let to: number = container.end - 1;
	if (children.length > 1 && index < children.length - 1) {
		from = previous ? text.indexOf(',', previous.end) + 1 : open;
		to = text.indexOf(',', target.end) + 1;
	} else if (previous) {
		from = previous.end;
		to = target.end;
	}
	return text.slice(0, from) + text.slice(to);
}

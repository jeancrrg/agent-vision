import {
	HOOKS,
	hookGroup,
	isCurrentHandler,
	isManagedEvent,
	isOwnHandler,
	type HookDefinition,
} from './hooks';
import {
	BYTE_ORDER_MARK,
	insertAtStart,
	JsonTextError,
	lineAt,
	memberOf,
	parseJsonText,
	removeChild,
	toValue,
	type JsonArrayNode,
	type JsonMember,
	type JsonNode,
	type JsonObjectNode,
} from './json-text';

export type SettingsReading =
	{ status: 'ok'; entries: OwnEntry[] } | { status: 'invalid'; line: number; message: string };

export interface OwnEntry {
	event: string;
	groupIndex: number;
	handlerIndex: number;
	matcher: unknown;
	handler: Record<string, unknown>;
}

class SettingsShapeError extends Error {
	readonly position: number;

	constructor(position: number, subject: string) {
		super(`Formato inesperado em ${subject}`);
		this.position = position;
	}
}

function isBlank(text: string | null): text is null {
	return text === null || text.trim() === '';
}

function asObject(node: JsonNode, subject: string): JsonObjectNode {
	if (node.type !== 'object') throw new SettingsShapeError(node.start, subject);
	return node;
}

function asArray(node: JsonNode, subject: string): JsonArrayNode {
	if (node.type !== 'array') throw new SettingsShapeError(node.start, subject);
	return node;
}

function assertUniqueKeys(members: JsonMember[], subject: string): void {
	const seen: Set<string> = new Set<string>();
	for (const member of members) {
		if (seen.has(member.key)) throw new SettingsShapeError(member.start, subject);
		seen.add(member.key);
	}
}

function assertShape(root: JsonObjectNode): void {
	const hookMembers: JsonMember[] = root.members.filter(
		(member: JsonMember) => member.key === 'hooks',
	);
	assertUniqueKeys(hookMembers, '"hooks"');
	if (!hookMembers[0]) return;
	const events: JsonMember[] = asObject(hookMembers[0].value, '"hooks"').members;
	assertUniqueKeys(events, '"hooks"');
	for (const event of events) {
		if (!isManagedEvent(event.key)) continue;
		const subject: string = `"hooks.${event.key}"`;
		for (const item of asArray(event.value, subject).items) {
			const handlers: JsonMember | undefined = memberOf(asObject(item, subject), 'hooks');
			if (!handlers) continue;
			for (const handler of asArray(handlers.value, subject).items) {
				asObject(handler, subject);
			}
		}
	}
}

function parseRoot(text: string): JsonObjectNode {
	const root: JsonObjectNode = asObject(parseJsonText(text), 'settings.json');
	assertShape(root);
	return root;
}

function hooksOf(root: JsonObjectNode): JsonObjectNode | null {
	const value: JsonNode | undefined = memberOf(root, 'hooks')?.value;
	return value?.type === 'object' ? value : null;
}

function handlersOf(group: JsonNode): JsonArrayNode | null {
	if (group.type !== 'object') return null;
	const value: JsonNode | undefined = memberOf(group, 'hooks')?.value;
	return value?.type === 'array' ? value : null;
}

function matcherOf(group: JsonNode): unknown {
	if (group.type !== 'object') return undefined;
	const value: JsonNode | undefined = memberOf(group, 'matcher')?.value;
	return value && toValue(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ownEntries(root: JsonObjectNode): OwnEntry[] {
	const entries: OwnEntry[] = [];
	for (const { key: event, value } of hooksOf(root)?.members ?? []) {
		if (value.type !== 'array') continue;
		for (const [groupIndex, group] of value.items.entries()) {
			for (const [handlerIndex, node] of (handlersOf(group)?.items ?? []).entries()) {
				const handler: unknown = toValue(node);
				if (!isRecord(handler) || !isOwnHandler(handler)) continue;
				const matcher: unknown = matcherOf(group);
				entries.push({ event, groupIndex, handlerIndex, matcher, handler });
			}
		}
	}
	return entries;
}

export function readSettings(text: string | null): SettingsReading {
	if (isBlank(text)) return { status: 'ok', entries: [] };
	try {
		return { status: 'ok', entries: ownEntries(parseRoot(text)) };
	} catch (error: unknown) {
		if (error instanceof JsonTextError || error instanceof SettingsShapeError) {
			return {
				status: 'invalid',
				line: lineAt(text, error.position),
				message: error.message,
			};
		}
		throw error;
	}
}

export function registeredEntries(entries: OwnEntry[], acceptAnyFormat: boolean): OwnEntry[] {
	return HOOKS.flatMap((definition: HookDefinition) => {
		const found: OwnEntry | undefined = entries.find(
			(entry: OwnEntry) =>
				entry.event === definition.name &&
				(acceptAnyFormat || isCurrentHandler(entry.handler, entry.matcher, definition)),
		);
		return found ? [found] : [];
	});
}

export function missingHooks(entries: OwnEntry[], acceptAnyFormat: boolean): HookDefinition[] {
	const registered: OwnEntry[] = registeredEntries(entries, acceptAnyFormat);
	return HOOKS.filter(
		(definition: HookDefinition) =>
			!registered.some((entry: OwnEntry) => entry.event === definition.name),
	);
}

function removeEntry(text: string, root: JsonObjectNode, entry: OwnEntry): string {
	const hooks: JsonObjectNode = hooksOf(root)!;
	const eventIndex: number = hooks.members.findIndex(
		(member: JsonMember) => member.key === entry.event,
	);
	const groups: JsonArrayNode = asArray(hooks.members[eventIndex]!.value, entry.event);
	const handlers: JsonArrayNode = handlersOf(groups.items[entry.groupIndex]!)!;
	if (handlers.items.length > 1) return removeChild(text, handlers, entry.handlerIndex);
	if (groups.items.length > 1) return removeChild(text, groups, entry.groupIndex);
	if (hooks.members.length > 1) return removeChild(text, hooks, eventIndex);
	const hooksIndex: number = root.members.findIndex(
		(member: JsonMember) => member.key === 'hooks',
	);
	return removeChild(text, root, hooksIndex);
}

export function removeEntries(
	text: string,
	selectNext: (entries: OwnEntry[]) => OwnEntry | undefined,
): string {
	let current: string = text;
	for (;;) {
		const root: JsonObjectNode = parseRoot(current);
		const entry: OwnEntry | undefined = selectNext(ownEntries(root));
		if (!entry) return current;
		current = removeEntry(current, root, entry);
	}
}

export function addHooks(text: string | null, definitions: HookDefinition[]): string {
	const groups = (selected: HookDefinition[]): Record<string, unknown> =>
		Object.fromEntries(
			selected.map((definition: HookDefinition) => [
				definition.name,
				[hookGroup(definition)],
			]),
		);

	const mark: string = text?.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
	if (isBlank(text)) {
		return `${mark}${JSON.stringify({ hooks: groups(definitions) }, null, '\t')}\n`;
	}

	const root: JsonObjectNode = parseRoot(text);
	const hooks: JsonObjectNode | null = hooksOf(root);
	if (!hooks) return insertAtStart(text, root, [{ key: 'hooks', value: groups(definitions) }]);

	const present: HookDefinition[] = definitions.filter((definition: HookDefinition) =>
		memberOf(hooks, definition.name),
	);
	const absent: HookDefinition[] = definitions.filter(
		(definition: HookDefinition) => !present.includes(definition),
	);
	let current: string =
		absent.length === 0
			? text
			: insertAtStart(
					text,
					hooks,
					Object.entries(groups(absent)).map(([key, value]: [string, unknown]) => ({
						key,
						value,
					})),
				);
	for (const definition of present) {
		const event: JsonMember = memberOf(hooksOf(parseRoot(current))!, definition.name)!;
		current = insertAtStart(current, asArray(event.value, definition.name), [
			{ value: hookGroup(definition) },
		]);
	}
	return current;
}

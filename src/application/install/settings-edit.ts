import {
	hookGroup,
	isCurrentHandler,
	isManagedEvent,
	isOwnHandler,
	type HookDefinition,
	type HookSet,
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
	| { status: 'ok'; entries: OwnEntry[]; hasDenyRule: boolean }
	| { status: 'invalid'; line: number; message: string };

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

function assertPermissionsShape(root: JsonObjectNode): void {
	const found: JsonMember[] = root.members.filter(
		(member: JsonMember) => member.key === 'permissions',
	);
	assertUniqueKeys(found, '"permissions"');
	if (!found[0]) return;
	const members: JsonMember[] = asObject(found[0].value, '"permissions"').members;
	const deny: JsonMember[] = members.filter((member: JsonMember) => member.key === 'deny');
	assertUniqueKeys(deny, '"permissions.deny"');
	if (deny[0]) asArray(deny[0].value, '"permissions.deny"');
}

function assertShape(set: HookSet, root: JsonObjectNode): void {
	if (set.denyRule !== null) assertPermissionsShape(root);
	const hookMembers: JsonMember[] = root.members.filter(
		(member: JsonMember) => member.key === 'hooks',
	);
	assertUniqueKeys(hookMembers, '"hooks"');
	if (!hookMembers[0]) return;
	const events: JsonMember[] = asObject(hookMembers[0].value, '"hooks"').members;
	assertUniqueKeys(events, '"hooks"');
	for (const event of events) {
		if (!isManagedEvent(set, event.key)) continue;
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

function parseRoot(set: HookSet, text: string): JsonObjectNode {
	const root: JsonObjectNode = asObject(parseJsonText(text), 'settings.local.json');
	assertShape(set, root);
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

function ownEntries(set: HookSet, root: JsonObjectNode): OwnEntry[] {
	const entries: OwnEntry[] = [];
	for (const { key: event, value } of hooksOf(root)?.members ?? []) {
		if (value.type !== 'array') continue;
		for (const [groupIndex, group] of value.items.entries()) {
			for (const [handlerIndex, node] of (handlersOf(group)?.items ?? []).entries()) {
				const handler: unknown = toValue(node);
				if (!isRecord(handler) || !isOwnHandler(set, handler)) continue;
				const matcher: unknown = matcherOf(group);
				entries.push({ event, groupIndex, handlerIndex, matcher, handler });
			}
		}
	}
	return entries;
}

function denyList(root: JsonObjectNode): JsonArrayNode | null {
	const permissions: JsonNode | undefined = memberOf(root, 'permissions')?.value;
	if (permissions?.type !== 'object') return null;
	const deny: JsonNode | undefined = memberOf(permissions, 'deny')?.value;
	return deny?.type === 'array' ? deny : null;
}

function ruleIndex(set: HookSet, root: JsonObjectNode): number {
	if (set.denyRule === null) return -1;
	const items: JsonNode[] = denyList(root)?.items ?? [];
	return items.findIndex((item: JsonNode) => toValue(item) === set.denyRule);
}

export function readSettings(set: HookSet, text: string | null): SettingsReading {
	if (isBlank(text)) return { status: 'ok', entries: [], hasDenyRule: false };
	try {
		const root: JsonObjectNode = parseRoot(set, text);
		return {
			status: 'ok',
			entries: ownEntries(set, root),
			hasDenyRule: ruleIndex(set, root) >= 0,
		};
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

export function registeredEntries(set: HookSet, entries: OwnEntry[]): OwnEntry[] {
	return set.definitions.flatMap((definition: HookDefinition) => {
		const found: OwnEntry | undefined = entries.find(
			(entry: OwnEntry) =>
				entry.event === definition.name &&
				isCurrentHandler(set, entry.handler, entry.matcher, definition),
		);
		return found ? [found] : [];
	});
}

export function missingHooks(set: HookSet, entries: OwnEntry[]): HookDefinition[] {
	const registered: OwnEntry[] = registeredEntries(set, entries);
	return set.definitions.filter(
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
	set: HookSet,
	text: string,
	selectNext: (entries: OwnEntry[]) => OwnEntry | undefined,
): string {
	let current: string = text;
	for (;;) {
		const root: JsonObjectNode = parseRoot(set, current);
		const entry: OwnEntry | undefined = selectNext(ownEntries(set, root));
		if (!entry) return current;
		current = removeEntry(current, root, entry);
	}
}

function removeRule(text: string, root: JsonObjectNode, index: number): string {
	const deny: JsonArrayNode = denyList(root)!;
	if (deny.items.length > 1) return removeChild(text, deny, index);
	const permissionsIndex: number = root.members.findLastIndex(
		(member: JsonMember) => member.key === 'permissions',
	);
	const permissions: JsonObjectNode = asObject(
		root.members[permissionsIndex]!.value,
		'"permissions"',
	);
	if (permissions.members.length === 1) return removeChild(text, root, permissionsIndex);
	const denyIndex: number = permissions.members.findIndex(
		(member: JsonMember) => member.key === 'deny',
	);
	return removeChild(text, permissions, denyIndex);
}

export function removeDenyRule(set: HookSet, text: string): string {
	let current: string = text;
	for (;;) {
		const root: JsonObjectNode = parseRoot(set, current);
		const index: number = ruleIndex(set, root);
		if (index < 0) return current;
		current = removeRule(current, root, index);
	}
}

export function addDenyRule(set: HookSet, text: string): string {
	const rule: string | null = set.denyRule;
	const root: JsonObjectNode = parseRoot(set, text);
	if (rule === null || ruleIndex(set, root) >= 0) return text;
	const permissions: JsonMember | undefined = memberOf(root, 'permissions');
	if (!permissions) {
		return insertAtStart(text, root, [{ key: 'permissions', value: { deny: [rule] } }]);
	}
	const deny: JsonArrayNode | null = denyList(root);
	if (deny) return insertAtStart(text, deny, [{ value: rule }]);
	const container: JsonObjectNode = asObject(permissions.value, '"permissions"');
	return insertAtStart(text, container, [{ key: 'deny', value: [rule] }]);
}

function groupsOf(set: HookSet, definitions: HookDefinition[]): Record<string, unknown> {
	return Object.fromEntries(
		definitions.map((definition: HookDefinition) => [
			definition.name,
			[hookGroup(set, definition)],
		]),
	);
}

export function settingsFragment(
	set: HookSet,
	definitions: HookDefinition[],
	withDenyRule: boolean,
): Record<string, unknown> {
	return {
		...(definitions.length > 0 ? { hooks: groupsOf(set, definitions) } : {}),
		...(withDenyRule && set.denyRule !== null ? { permissions: { deny: [set.denyRule] } } : {}),
	};
}

function createSettings(set: HookSet, text: string | null, definitions: HookDefinition[]): string {
	const mark: string = text?.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
	const fragment: Record<string, unknown> = settingsFragment(set, definitions, true);
	return `${mark}${JSON.stringify(fragment, null, '\t')}\n`;
}

export function addHooks(set: HookSet, text: string | null, definitions: HookDefinition[]): string {
	if (isBlank(text)) return createSettings(set, text, definitions);
	if (definitions.length === 0) return text;

	const root: JsonObjectNode = parseRoot(set, text);
	const hooks: JsonObjectNode | null = hooksOf(root);
	if (!hooks) {
		return insertAtStart(text, root, [{ key: 'hooks', value: groupsOf(set, definitions) }]);
	}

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
					Object.entries(groupsOf(set, absent)).map(
						([key, value]: [string, unknown]) => ({ key, value }),
					),
				);
	for (const definition of present) {
		const updated: JsonObjectNode = hooksOf(parseRoot(set, current))!;
		const event: JsonMember = memberOf(updated, definition.name)!;
		current = insertAtStart(current, asArray(event.value, definition.name), [
			{ value: hookGroup(set, definition) },
		]);
	}
	return current;
}

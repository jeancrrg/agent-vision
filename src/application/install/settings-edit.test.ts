import { describe, expect, it } from 'vitest';
import { PROJECT_HOOKS, type HookDefinition } from './hooks';
import {
	addDenyRule,
	missingHooks,
	readSettings,
	removeDenyRule,
	removeEntries,
	type OwnEntry,
	type SettingsReading,
} from './settings-edit';

const ARGUMENT: string = '${CLAUDE_PROJECT_DIR}/agent-vision/collector.mjs';
const RULE: string = 'Edit(/agent-vision/**)';

const own: object = { type: 'command', command: 'node', args: [ARGUMENT, 'Stop'], timeout: 5 };
const other: object = { type: 'command', command: 'other' };

describe('readSettings', () => {
	it.each([null, '', ' \n'])('should find nothing when the text is %j', (text: string | null) => {
		expect(readSettings(PROJECT_HOOKS, text)).toEqual({
			status: 'ok',
			entries: [],
			hasDenyRule: false,
		});
	});

	it('should return only its own handlers when the group is shared with others', () => {
		const reading: SettingsReading = readSettings(
			PROJECT_HOOKS,
			JSON.stringify({ hooks: { Stop: [{ hooks: [other, own] }] } }),
		);

		expect(reading).toEqual({
			status: 'ok',
			entries: [
				{ event: 'Stop', groupIndex: 0, handlerIndex: 1, matcher: undefined, handler: own },
			],
			hasDenyRule: false,
		});
	});

	it.each<[string, string, string]>([
		['the root is a list', '[]', 'settings.local.json'],
		['permissions is not an object', '{"permissions": 1}', '"permissions"'],
		['deny is not a list', '{"permissions": {"deny": {}}}', '"permissions.deny"'],
		['a group is not an object', '{"hooks": {"Stop": [1]}}', '"hooks.Stop"'],
		['a key is repeated', '{"hooks": {}, "hooks": {}}', '"hooks"'],
	])(
		'should report the unexpected shape when %s',
		(_name: string, text: string, subject: string) => {
			expect(readSettings(PROJECT_HOOKS, text)).toEqual({
				status: 'invalid',
				line: 1,
				message: `Formato inesperado em ${subject}`,
			});
		},
	);

	it('should ignore the shape of events it does not manage', () => {
		expect(readSettings(PROJECT_HOOKS, '{"hooks": {"Notification": 1}}')).toMatchObject({
			status: 'ok',
			entries: [],
		});
	});
});

describe('missingHooks', () => {
	it('should treat a hook as missing when its matcher is outdated', () => {
		const entry: OwnEntry = {
			event: 'PostToolUse',
			groupIndex: 0,
			handlerIndex: 0,
			matcher: 'Task',
			handler: { type: 'command', command: 'node', args: [ARGUMENT, 'PostToolUse'] },
		};

		expect(missingHooks(PROJECT_HOOKS, [entry])).toEqual(PROJECT_HOOKS.definitions);
	});

	it('should return only the absent hooks when some are already registered', () => {
		const entries: OwnEntry[] = ['Stop', 'SessionEnd'].map((name: string): OwnEntry => ({
			event: name,
			groupIndex: 0,
			handlerIndex: 0,
			matcher: undefined,
			handler: { type: 'command', command: 'node', args: [ARGUMENT, name] },
		}));

		expect(
			missingHooks(PROJECT_HOOKS, entries).map(({ name }: HookDefinition) => name),
		).toEqual([
			'SessionStart',
			'UserPromptSubmit',
			'SubagentStart',
			'SubagentStop',
			'PreToolUse',
			'PostToolUse',
			'PermissionRequest',
			'PostToolBatch',
			'Interrupt',
			'StopFailure',
		]);
	});
});

describe('settings text edits', () => {
	it('should keep the third-party handler when its own handler is removed', () => {
		const text: string = JSON.stringify({ hooks: { Stop: [{ hooks: [own, other] }] } });

		const result: string = removeEntries(
			PROJECT_HOOKS,
			text,
			(entries: OwnEntry[]) => entries[0],
		);

		expect(JSON.parse(result)).toEqual({ hooks: { Stop: [{ hooks: [other] }] } });
	});

	it('should add the protection rule only once when it is added again', () => {
		const added: string = addDenyRule(PROJECT_HOOKS, '{"permissions": {"deny": ["x"]}}');

		expect(addDenyRule(PROJECT_HOOKS, added)).toBe(added);
		expect(JSON.parse(added)).toEqual({ permissions: { deny: [RULE, 'x'] } });
	});

	it('should remove every copy of the protection rule and keep the other rules', () => {
		const text: string = JSON.stringify({ permissions: { deny: [RULE, 'x', RULE] } });

		expect(JSON.parse(removeDenyRule(PROJECT_HOOKS, text))).toEqual({
			permissions: { deny: ['x'] },
		});
	});
});

import { describe, expect, it } from 'vitest';
import { createMemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import { blockingNames, hasOtherBackup } from './setup-plan';

const BACKUP: string = 'agent-vision/settings.local.json.bak';

function blocked(name: string, isRemoval: boolean): string[] {
	return blockingNames({ conflicts: [], foreign: [name], hasFolder: true }, isRemoval);
}

describe('blockingNames', () => {
	it.each([
		'.gitignore',
		'.GitIgnore',
		'settings.local.json.bak',
		'Collector.mjs',
		'Collector-Errors.log',
		'Events',
	])('should block the removal when the foreign item is %s', (name: string) => {
		expect(blocked(name, true)).toEqual([name]);
	});

	it.each(['notes.txt', 'collector.mjs', 'collector-errors.log', 'events'])(
		'should let the removal proceed when the foreign item is %s',
		(name: string) => {
			expect(blocked(name, true)).toEqual([]);
		},
	);

	it('should block the configuration when there is any foreign item', () => {
		expect(blocked('notes.txt', false)).toEqual(['notes.txt']);
	});

	it('should always block when a path conflicts', () => {
		expect(
			blockingNames({ conflicts: ['.Claude'], foreign: [], hasFolder: false }, true),
		).toEqual(['.Claude']);
	});
});

describe('hasOtherBackup', () => {
	it.each<[boolean, Record<string, string>, string | null]>([
		[false, {}, '{}'],
		[false, { [BACKUP]: '{}' }, '{}'],
		[true, { [BACKUP]: '{}' }, '{ }'],
		[true, { [BACKUP]: '{}' }, null],
	])(
		'should answer %s when the folder holds %j and the settings are %j',
		async (expected: boolean, files: Record<string, string>, settings: string | null) => {
			const bytes: Uint8Array | null =
				settings === null ? null : new TextEncoder().encode(settings);

			await expect(
				hasOtherBackup(createMemoryProjectFolder('demo', files), bytes),
			).resolves.toBe(expected);
		},
	);
});

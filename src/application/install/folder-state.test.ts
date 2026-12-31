import { describe, expect, it } from 'vitest';
import { createMemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import { classifyCollectorFolder, inspectRoot, type CollectorFolderState } from './folder-state';

describe('inspectRoot', () => {
	it('should report names that differ in case as conflicts', async () => {
		await expect(
			inspectRoot(
				createMemoryProjectFolder('demo', {
					'.claude/Settings.local.json': '{}',
					'Agent-Vision/.gitignore': '*\n',
				}),
			),
		).resolves.toEqual({
			conflicts: ['.claude/Settings.local.json', 'Agent-Vision'],
			foreign: [],
			hasFolder: false,
		});
	});

	it('should list only unknown or mistyped items as foreign', async () => {
		await expect(
			inspectRoot(
				createMemoryProjectFolder('demo', {
					'agent-vision/.gitignore': '*\n',
					'agent-vision/events': 'x',
					'agent-vision/notes.txt': 'x',
				}),
			),
		).resolves.toEqual({
			conflicts: [],
			foreign: ['events', 'notes.txt'],
			hasFolder: true,
		});
	});
});

describe('classifyCollectorFolder', () => {
	it.each<[string, Record<string, string>, CollectorFolderState]>([
		['the collector is the current one', { 'collector.mjs': 'new' }, { status: 'current' }],
		['the collector is another one', { 'collector.mjs': 'old' }, { status: 'different' }],
		['there is no collector', {}, { status: 'missing_collector' }],
		[
			'there is a foreign file',
			{ 'notes.txt': 'x' },
			{ status: 'foreign_content', names: ['notes.txt'] },
		],
	])(
		'should classify the folder when %s',
		async (_name: string, files: Record<string, string>, expected: CollectorFolderState) => {
			await expect(
				classifyCollectorFolder(createMemoryProjectFolder('agent-vision', files), 'new'),
			).resolves.toEqual(expected);
		},
	);
});

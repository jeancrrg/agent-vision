import { describe, expect, it } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../../adapters/fs-memory/memory-project-folder';
import {
	createProjectWriter,
	type ProjectWriter,
	type RemovablePath,
	type WritableFile,
} from './project-writer';

const forbidden: string[] = [
	'agents/alpha.md',
	'settings.local.json',
	'../settings.json',
	'/settings.json',
	'agent-vision/../settings.json',
	'agent-vision/events/s1.jsonl',
	'',
];

describe('ProjectWriter', (): void => {
	it.each(forbidden)('should refuse to write to %j', async (path: string): Promise<void> => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja');
		const writer: ProjectWriter = createProjectWriter(folder);
		await expect(writer.writeText(path as WritableFile, 'x')).rejects.toThrow();
		await expect(folder.list('')).resolves.toEqual([]);
	});

	it.each([...forbidden, 'settings.json', 'agent-vision/.gitignore', 'agents'])(
		'should refuse to remove %j',
		async (path: string): Promise<void> => {
			const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', {
				'agents/alpha.md': 'a',
				'settings.json': '{}',
				'agent-vision/.gitignore': 'x',
			});
			const writer: ProjectWriter = createProjectWriter(folder);
			await expect(writer.remove(path as RemovablePath)).rejects.toThrow();
			await expect(folder.readText('agents/alpha.md')).resolves.toBe('a');
			await expect(folder.readText('settings.json')).resolves.toBe('{}');
			await expect(folder.readText('agent-vision/.gitignore')).resolves.toBe('x');
		},
	);

	it('should remove the agent-vision folder only when it is empty', async (): Promise<void> => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', {
			'agent-vision/.gitignore': 'x',
		});
		const writer: ProjectWriter = createProjectWriter(folder);
		await writer.remove('agent-vision');
		await expect(folder.readText('agent-vision/.gitignore')).resolves.toBe('x');

		const empty: MemoryProjectFolder = createMemoryProjectFolder('loja');
		await empty.createDirectory('agent-vision');
		await createProjectWriter(empty).remove('agent-vision');
		await expect(empty.list('')).resolves.toEqual([]);
	});

	it('should create the events folder', async (): Promise<void> => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja');
		await createProjectWriter(folder).createEventsDirectory();
		await expect(folder.list('agent-vision')).resolves.toEqual([
			{ name: 'events', kind: 'directory' },
		]);
	});
});

import { describe, expect, it } from 'vitest';
import { createDemoProjectFolder } from '../adapters/fs-memory/demo-project';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../adapters/fs-memory/memory-project-folder';
import { describeProject } from './describe-project';

describe('describeProject', () => {
	it('should return the folder name and count the .md files in agents', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('loja', {
			'agents/alpha.md': '',
			'agents/beta.md': '',
			'agents/notas.txt': '',
			'agents/arquivo/velho.md': '',
			'README.md': '',
		});

		await expect(describeProject(folder)).resolves.toEqual({ name: 'loja', agentCount: 2 });
	});

	it('should return zero agents when there is no agents folder', async () => {
		await expect(describeProject(createMemoryProjectFolder('vazio'))).resolves.toEqual({
			name: 'vazio',
			agentCount: 0,
		});
	});

	it('should return three agents when reading the synthetic demo project', async () => {
		await expect(describeProject(createDemoProjectFolder())).resolves.toEqual({
			name: 'projeto-demo',
			agentCount: 3,
		});
	});
});

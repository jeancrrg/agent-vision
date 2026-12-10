import { describe, expect, it } from 'vitest';
import { createDemoProjectFolder } from '../adapters/fs-memory/demo-project';
import { createMemoryProjectFolder } from '../adapters/fs-memory/memory-project-folder';
import { describeProject } from './describe-project';

describe('US-04: resumo do projeto lido pela porta ProjectFolder', () => {
  it('informa o nome da pasta e conta os arquivos .md de .claude/agents', async () => {
    const folder = createMemoryProjectFolder('loja', {
      '.claude/agents/alpha.md': '',
      '.claude/agents/beta.md': '',
      '.claude/agents/notas.txt': '',
      '.claude/agents/arquivo/velho.md': '',
      'README.md': '',
    });

    await expect(describeProject(folder)).resolves.toEqual({ name: 'loja', agentCount: 2 });
  });

  it('pasta sem .claude/agents tem zero agentes', async () => {
    await expect(describeProject(createMemoryProjectFolder('vazio'))).resolves.toEqual({
      name: 'vazio',
      agentCount: 0,
    });
  });

  it('o projeto sintético da demonstração tem três agentes', async () => {
    await expect(describeProject(createDemoProjectFolder())).resolves.toEqual({
      name: 'projeto-demo',
      agentCount: 3,
    });
  });
});

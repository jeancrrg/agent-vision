import { createMemoryProjectFolder, type MemoryProjectFolder } from './memory-project-folder';

const agent = (name: string, description: string) =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\nAgente sintético da demonstração.\n`;

/** Projeto inventado para o modo demonstração; nenhum dado real. */
export function createDemoProjectFolder(): MemoryProjectFolder {
  return createMemoryProjectFolder('projeto-demo', {
    '.claude/agents/alpha.md': agent('alpha', 'Primeiro agente de exemplo.'),
    '.claude/agents/beta.md': agent('beta', 'Segundo agente de exemplo.'),
    '.claude/agents/gamma.md': agent('gamma', 'Terceiro agente de exemplo.'),
  });
}

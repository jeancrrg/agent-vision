import { createMemoryProjectFolder, type MemoryProjectFolder } from './memory-project-folder';

const agent = (name: string, description: string): string =>
	`---\nname: ${name}\ndescription: ${description}\n---\n\nAgente sintético da demonstração.\n`;

export const DEMO_AGENTS: Readonly<Record<'alpha' | 'beta' | 'gamma', string>> = {
	alpha: 'Primeiro agente de exemplo.',
	beta: 'Segundo agente de exemplo.',
	gamma: 'Terceiro agente de exemplo.',
};

export function createDemoProjectFolder(): MemoryProjectFolder {
	return createMemoryProjectFolder(
		'projeto-demo',
		Object.fromEntries(
			Object.entries(DEMO_AGENTS).map(([name, description]: [string, string]) => [
				`agents/${name}.md`,
				agent(name, description),
			]),
		),
	);
}

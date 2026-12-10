import type { ProjectFolder } from '../ports/project-folder';

export interface ProjectSummary {
  name: string;
  /** Arquivos de agente em .claude/agents, válidos ou não (RN-12). */
  agentCount: number;
}

export async function describeProject(folder: ProjectFolder): Promise<ProjectSummary> {
  const entries = await folder.list('.claude/agents');
  const agents = entries.filter((entry) => entry.kind === 'file' && entry.name.endsWith('.md'));
  return { name: folder.name, agentCount: agents.length };
}

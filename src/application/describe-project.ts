import type { DirectoryEntry, ProjectFolder } from '../ports/project-folder';

export interface ProjectSummary {
	name: string;
	agentCount: number;
}

export async function describeProject(folder: ProjectFolder): Promise<ProjectSummary> {
	const entries: DirectoryEntry[] = await folder.list('agents');
	const agents: DirectoryEntry[] = entries.filter(
		(entry: DirectoryEntry) => entry.kind === 'file' && entry.name.endsWith('.md'),
	);
	return { name: folder.name, agentCount: agents.length };
}

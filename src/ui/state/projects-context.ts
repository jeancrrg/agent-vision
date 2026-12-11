import { createContext } from 'react';
import type { OpenedProject, ProjectCatalog } from '../../application/project-catalog';

export const DEMO_PROJECT_ID: string = 'demo';

export interface ProjectsValue {
	catalog?: ProjectCatalog;
	demo?: OpenedProject;
}

export const ProjectsContext: React.Context<ProjectsValue> = createContext<ProjectsValue>({});

import { createContext } from 'react';
import type { ProjectSummary } from '../../application/describe-project';

export const DemoProjectContext: React.Context<ProjectSummary | undefined> = createContext<
	ProjectSummary | undefined
>(undefined);

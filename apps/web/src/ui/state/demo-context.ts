import { createContext } from 'react';
import type { ProjectSummary } from '../../application/describe-project';

export const DemoProjectContext = createContext<ProjectSummary | undefined>(undefined);

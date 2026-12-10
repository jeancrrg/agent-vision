import { createContext } from 'react';
import type { ProjectSummary } from '../../application/describe-project';

/** Projeto da demonstração; undefined no uso normal. */
export const DemoProjectContext = createContext<ProjectSummary | undefined>(undefined);

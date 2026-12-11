import { createContext } from 'react';
import type { ProjectSummary } from '../../application/describe-project';
import type { MonitoringInstaller } from '../../application/install/types';

export const DEMO_PROJECT_ID: string = 'demo';

export const DemoProjectContext: React.Context<ProjectSummary | undefined> = createContext<
	ProjectSummary | undefined
>(undefined);

export const DemoInstallerContext: React.Context<MonitoringInstaller | undefined> = createContext<
	MonitoringInstaller | undefined
>(undefined);

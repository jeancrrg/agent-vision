import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createDemoProjectFolder } from './adapters/fs-memory/demo-project';
import type { MemoryProjectFolder } from './adapters/fs-memory/memory-project-folder';
import { describeProject, type ProjectSummary } from './application/describe-project';
import { createMonitoringInstaller } from './application/install/monitoring-installer';
import type { MonitoringInstaller } from './application/install/types';
import { App } from './ui/shell/app/app';
import { hasDirectoryPicker, isDemoMode } from './ui/support';
import './ui/theme';
import collector from '../generated/collector.mjs?raw';

const container: HTMLElement | null = document.getElementById('root');
if (!container) throw new Error('Elemento #root não encontrado');

const demoFolder: MemoryProjectFolder | undefined = isDemoMode(window.location.search)
	? createDemoProjectFolder()
	: undefined;
const demoProject: ProjectSummary | undefined = demoFolder && (await describeProject(demoFolder));
const demoInstaller: MonitoringInstaller | undefined =
	demoFolder && createMonitoringInstaller(demoFolder, collector);

createRoot(container).render(
	<StrictMode>
		<App
			supported={hasDirectoryPicker(window)}
			demoProject={demoProject}
			demoInstaller={demoInstaller}
		/>
	</StrictMode>,
);

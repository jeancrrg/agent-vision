import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createFsAccessFolderPicker } from './adapters/fs-access/fs-access-folder-picker';
import { createDemoLiveFeed } from './adapters/fs-memory/demo-live-feed';
import { createDemoProjectFolder } from './adapters/fs-memory/demo-project';
import type { MemoryProjectFolder } from './adapters/fs-memory/memory-project-folder';
import { createIndexedDbStorage } from './adapters/indexeddb/indexeddb-storage';
import { describeProject, type ProjectSummary } from './application/describe-project';
import { createMonitoringInstaller } from './application/install/monitoring-installer';
import {
	createProjectCatalog,
	type OpenedProject,
	type ProjectCatalog,
} from './application/project-catalog';
import { App } from './ui/shell/app/app';
import { DEMO_PROJECT_ID } from './ui/state/projects-context';
import { hasDirectoryPicker, isDemoMode, resumeHash } from './ui/support';
import './ui/theme';
import collector from '../generated/collector.mjs?raw';

const container: HTMLElement | null = document.getElementById('root');
if (!container) throw new Error('Elemento #root não encontrado');

const demoFolder: MemoryProjectFolder | undefined = isDemoMode(window.location.search)
	? createDemoProjectFolder()
	: undefined;
const demoSummary: ProjectSummary | undefined = demoFolder && (await describeProject(demoFolder));
const demo: OpenedProject | undefined = demoFolder &&
	demoSummary && {
		...demoSummary,
		id: DEMO_PROJECT_ID,
		installer: createMonitoringInstaller(demoFolder, collector),
		live: createDemoLiveFeed({ now: (): Date => new Date() }),
	};
const supported: boolean = hasDirectoryPicker(window);
const catalog: ProjectCatalog | undefined =
	supported && !demoFolder
		? createProjectCatalog({
				picker: createFsAccessFolderPicker(window),
				storage: createIndexedDbStorage(),
				collector,
			})
		: undefined;

const lastId: string | null = catalog ? await catalog.lastOpened().catch((): null => null) : null;
const resume: string | null = resumeHash(window.location.hash, lastId);
if (resume !== null) window.history.replaceState(null, '', resume);

createRoot(container).render(
	<StrictMode>
		<App supported={supported} catalog={catalog} demo={demo} />
	</StrictMode>,
);

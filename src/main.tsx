import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createFsAccessFolderPicker } from './adapters/fs-access/fs-access-folder-picker';
import { createDemoLiveFeed } from './adapters/fs-memory/demo-live-feed';
import { createDemoProjectFolder } from './adapters/fs-memory/demo-project';
import type { MemoryProjectFolder } from './adapters/fs-memory/memory-project-folder';
import { createIndexedDbStorage } from './adapters/indexeddb/indexeddb-storage';
import { createLiveWorkerFeed, type WorkerLike } from './adapters/live-worker/live-worker-feed';
import { describeProject, type ProjectSummary } from './application/describe-project';
import { createMonitoringInstaller } from './application/install/monitoring-installer';
import {
	createProjectCatalog,
	type OpenedProject,
	type ProjectCatalog,
} from './application/project-catalog';
import type { LiveFeed } from './application/live-feed';
import type { FolderGrant } from './ports/folder-picker';
import { App } from './ui/shell/app/app';
import { DEMO_PROJECT_ID } from './ui/state/projects-context';
import { hasDirectoryPicker, isDemoMode, resumeHash } from './ui/support';
import { texts } from './ui/texts';
import './ui/theme';
import collector from '../generated/collector.mjs?raw';

const container: HTMLElement | null = document.getElementById('root');
if (!container) throw new Error(texts.app.rootMissing);

const previewOffice: boolean = import.meta.env.DEV;
const demoFolder: MemoryProjectFolder | undefined =
	isDemoMode(window.location.search) || previewOffice ? createDemoProjectFolder() : undefined;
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
				createLiveFeed: (grant: FolderGrant): LiveFeed =>
					createLiveWorkerFeed({
						grant,
						createWorker: (): WorkerLike =>
							new Worker(new URL('./worker/live.worker.ts', import.meta.url), {
								type: 'module',
							}),
						isVisible: (): boolean => document.visibilityState === 'visible',
						onVisibilityChange: (listener: () => void): (() => void) => {
							document.addEventListener('visibilitychange', listener);
							return (): void =>
								document.removeEventListener('visibilitychange', listener);
						},
					}),
			})
		: undefined;

const lastId: string | null = catalog ? await catalog.lastOpened().catch((): null => null) : null;
const resume: string | null = resumeHash(window.location.hash, lastId);
if (resume !== null) window.history.replaceState(null, '', resume);
if (previewOffice && ['', '#', '#/'].includes(window.location.hash)) {
	window.history.replaceState(null, '', `#/p/${DEMO_PROJECT_ID}/ao-vivo`);
}

createRoot(container).render(
	<StrictMode>
		<App supported={supported} catalog={catalog} demo={demo} />
	</StrictMode>,
);

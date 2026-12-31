import type { FolderGrant } from '../../ports/folder-picker';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';
import {
	classifyCollectorFolder,
	inspectRoot,
	SETUP_PATHS,
	type RootInspection,
} from './folder-state';
import { applyPlan } from './setup-apply';
import { planInstallation, planUninstall, type PlanOutcome, type SetupPlan } from './setup-plan';
import type {
	ApplyResult,
	PickRootResult,
	ProjectSetup,
	ProjectSetupDependencies,
	SetupPlanResult,
	SetupProject,
} from './setup-types';

export { classifyCollectorFolder, SETUP_PATHS, type CollectorFolderState } from './folder-state';
export { HOOKS_VERSION } from './hooks';
export type * from './setup-types';

const GLOBAL_MARKERS: readonly string[] = ['.credentials.json', 'history.jsonl'];
const CLAUDE_GLOBAL_MARKERS: readonly string[] = [...GLOBAL_MARKERS, 'projects'];

const holdsMarker = (entries: DirectoryEntry[], markers: readonly string[]): boolean =>
	entries.some((entry: DirectoryEntry) => markers.includes(entry.name.toLowerCase()));

function createSetup(
	grant: FolderGrant,
	project: SetupProject | null,
	dependencies: ProjectSetupDependencies,
): ProjectSetup {
	let root: FolderGrant | null = grant;
	let pending: SetupPlan | null = null;
	let isRemovalStarted: boolean = false;

	function held(): FolderGrant {
		if (!root) throw new Error('A pasta raiz já foi liberada');
		return root;
	}

	async function isProjectFolder(current: FolderGrant): Promise<boolean> {
		const folder: FolderGrant | null = await current.child(SETUP_PATHS.folder);
		if (!project?.folder) return false;
		return folder ? folder.isSameFolder(project.folder) : isRemovalStarted;
	}

	function keep(outcome: PlanOutcome): SetupPlanResult {
		if (outcome.status !== 'ready') return outcome;
		pending = outcome.plan;
		return { status: 'ready', preview: outcome.plan.preview };
	}

	async function record(current: FolderGrant, plan: SetupPlan, name: string): Promise<void> {
		if (plan.removal) {
			if (project) {
				const historyKept: boolean = !plan.removal.deleteHistory;
				await dependencies.forgetProject(project, { historyKept });
			}
			return;
		}
		const folder: FolderGrant | null = await current.child(SETUP_PATHS.folder);
		if (!folder) throw new Error('A pasta agent-vision não está mais na raiz');
		await dependencies.saveProject({ project, name, folder });
	}

	function release(): void {
		root = null;
		pending = null;
	}

	return {
		folderName: grant.name,
		project,
		release,

		async planInstall(): Promise<SetupPlanResult> {
			const current: FolderGrant = held();
			pending = null;
			return keep(await planInstallation(current.open(), dependencies.collector));
		},

		async planRemoval(options: { deleteHistory: boolean }): Promise<SetupPlanResult> {
			const current: FolderGrant = held();
			pending = null;
			if (!(await isProjectFolder(current))) return { status: 'other_folder' };
			return keep(await planUninstall(current.open(), options));
		},

		async apply(name: string): Promise<ApplyResult> {
			const current: FolderGrant = held();
			const plan: SetupPlan | null = pending;
			if (!plan) throw new Error('Não há prévia para aplicar');
			pending = null;
			const postpone = (status: 'stale_app' | 'access_denied'): ApplyResult => {
				pending = plan;
				return { status };
			};

			if (await dependencies.isAppStale(project)) return postpone('stale_app');
			if (plan.removal && !(await isProjectFolder(current)))
				return { status: 'other_folder' };
			if (!(await current.requestAccess('readwrite'))) return postpone('access_denied');
			if (plan.removal) isRemovalStarted = true;

			const result: ApplyResult = await applyPlan(
				current.open(),
				plan,
				dependencies.collector,
			);
			if (result.status !== 'applied') return result;
			try {
				await record(current, plan, name);
			} catch {
				return { status: 'incomplete', path: null, backupKept: false };
			}
			release();
			return result;
		},
	};
}

async function refusalOf(grant: FolderGrant, collector: string): Promise<PickRootResult | null> {
	const folder: ProjectFolder = grant.open();
	const name: string = grant.name.toLowerCase();
	const isClaude: boolean = name === SETUP_PATHS.claude;
	const markers: readonly string[] = isClaude ? CLAUDE_GLOBAL_MARKERS : GLOBAL_MARKERS;
	const entries: DirectoryEntry[] = await folder.listExisting('');
	if (holdsMarker(entries, markers)) return { status: 'global_folder' };
	for (const entry of entries) {
		if (entry.kind !== 'directory' || entry.name.toLowerCase() !== SETUP_PATHS.claude) continue;
		if (holdsMarker(await folder.listExisting(entry.name), CLAUDE_GLOBAL_MARKERS)) {
			return { status: 'global_folder' };
		}
	}
	if (isClaude) return { status: 'claude_folder' };
	if (
		name === SETUP_PATHS.folder &&
		entries.length > 0 &&
		(await classifyCollectorFolder(folder, collector)).status !== 'foreign_content'
	) {
		return { status: 'own_folder' };
	}
	return null;
}

export async function pickProjectRoot(
	dependencies: ProjectSetupDependencies,
	project: SetupProject | null = null,
): Promise<PickRootResult> {
	const grant: FolderGrant | null = await dependencies.picker.pick();
	if (!grant) return { status: 'cancelled' };
	const refusal: PickRootResult | null = await refusalOf(grant, dependencies.collector);
	if (refusal) return refusal;

	const inspection: RootInspection = await inspectRoot(grant.open());
	if (inspection.conflicts.length > 0) {
		return { status: 'foreign_content', names: inspection.conflicts };
	}
	const folder: FolderGrant | null = inspection.hasFolder
		? await grant.child(SETUP_PATHS.folder)
		: null;
	const found: SetupProject | null = folder ? await dependencies.findProject(folder) : null;
	if (project && found && found.id !== project.id) {
		return { status: 'other_project', name: found.name };
	}
	const known: SetupProject | null = project ?? found;
	const isKnownFolder: boolean =
		!!folder && !!known?.folder && (await folder.isSameFolder(known.folder));
	if (project && !isKnownFolder && !(await dependencies.isReplaceable(project))) {
		return { status: 'other_folder' };
	}
	if (!isKnownFolder && inspection.foreign.length > 0) {
		return { status: 'foreign_content', names: inspection.foreign };
	}
	return { status: 'selected', setup: createSetup(grant, known, dependencies) };
}

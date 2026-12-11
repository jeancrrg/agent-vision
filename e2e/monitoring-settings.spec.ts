import { COLLECTOR_VERSION } from '../src/contract/version';
import type {
	ApplyResult,
	ChangePlan,
	DiffLine,
	MonitoringState,
	PlanResult,
} from '../src/application/install/types';
import {
	BACKUP,
	COLLECTOR,
	createProject,
	GITIGNORE,
	HOOK_NAMES,
	install,
	loadSettings,
	ownHandlers,
	planOf,
	readBundle,
	SETTINGS,
	settingsOf,
	snapshot,
	uninstall,
	type Group,
	type Project,
	type Settings,
} from './monitoring-harness';
import { expect, test } from './support';

const OLD_VERSION: string = '0.9.0';
const EVENTS_FILE: string = 'agent-vision/events/sessao-sintetica.jsonl';

function linesOf(plan: ChangePlan, kind: DiffLine['kind']): string[] {
	return (plan.settings?.diff ?? [])
		.filter((line: DiffLine): boolean => line.kind === kind)
		.map((line: DiffLine): string => line.text);
}

for (const [label, original] of [
	['missing', null],
	['empty', 'empty'],
] as const) {
	test(`should only add lines in the preview and create every file when settings.json is ${label}`, async (): Promise<void> => {
		const files: Record<string, string> =
			original === null ? {} : { [SETTINGS]: await loadSettings(original) };
		const target: Project = await createProject(files);

		await expect(target.installer.describe()).resolves.toMatchObject({
			status: 'not_installed',
		});
		const plan: ChangePlan = planOf(await target.installer.planInstall());
		expect(linesOf(plan, 'removed')).toEqual([]);
		expect(linesOf(plan, 'added').length).toBeGreaterThan(0);
		await expect(snapshot(target.folder)).resolves.toEqual(files);

		await expect(install(target)).resolves.toMatchObject({
			status: 'applied',
			state: { status: 'installed', installedVersion: COLLECTOR_VERSION, problems: [] },
		});
		const after: Record<string, string> = await snapshot(target.folder);
		expect(Object.keys(after).sort()).toEqual(
			[
				'agent-vision/',
				GITIGNORE,
				COLLECTOR,
				'agent-vision/events/',
				...(original === null ? [] : [BACKUP]),
				SETTINGS,
			].sort(),
		);
		expect(after[BACKUP]).toBe(files[SETTINGS]);
		expect(after[COLLECTOR]).toBe(await readBundle());
		expect(ownHandlers(await settingsOf(target))).toHaveLength(HOOK_NAMES.length);
	});
}

test('should keep third-party hooks identical when installing', async (): Promise<void> => {
	const original: string = await loadSettings('third-party');
	const target: Project = await createProject({ [SETTINGS]: original });
	const plan: ChangePlan = planOf(await target.installer.planInstall());

	expect(linesOf(plan, 'removed')).toEqual([]);
	await install(target);

	const before: Settings = JSON.parse(original) as Settings;
	const after: Settings = await settingsOf(target);
	expect({ ...after, hooks: undefined }).toEqual({ ...before, hooks: undefined });
	for (const [event, groups] of Object.entries(before.hooks ?? {})) {
		const added: number = HOOK_NAMES.includes(event) ? 1 : 0;
		const kept: Group[] = after.hooks?.[event]?.slice(added) ?? [];
		expect(JSON.stringify(kept), event).toBe(JSON.stringify(groups));
	}
	const written: string = (await target.folder.readText(SETTINGS)) ?? '';
	const remaining: string[] = written.split('\n');
	for (const line of original.split('\n')) {
		const index: number = remaining.indexOf(line);
		expect(index, `linha original fora de ordem ou alterada: ${line}`).toBeGreaterThanOrEqual(
			0,
		);
		remaining.splice(0, index + 1);
	}
	await expect(target.folder.readText(BACKUP)).resolves.toBe(original);
});

test('should block the installation with the error and line and write nothing when settings.json is invalid', async (): Promise<void> => {
	const original: string = await loadSettings('invalid');
	const target: Project = await createProject({ [SETTINGS]: original });

	await expect(target.installer.planInstall()).resolves.toEqual({
		status: 'invalid_settings',
		line: 5,
		message: 'JSON inválido',
	});
	await expect(target.installer.describe()).resolves.toMatchObject({
		status: 'problem',
		problems: [{ kind: 'invalid_settings', line: 5 }],
	});
	await expect(snapshot(target.folder)).resolves.toEqual({ [SETTINGS]: original });
});

test('should cancel and rebuild the preview when settings.json changes before confirmation', async (): Promise<void> => {
	const original: string = await loadSettings('third-party');
	const changed: string = original.replace('"sonnet"', '"haiku"');
	const target: Project = await createProject({ [SETTINGS]: original });
	const plan: ChangePlan = planOf(await target.installer.planInstall());
	await target.folder.writeText(SETTINGS, changed);

	const result: ApplyResult = await target.installer.apply(plan, {
		gitignoreLines: plan.gitignoreLines,
	});

	expect(result.status).toBe('settings_changed');
	await expect(snapshot(target.folder)).resolves.toEqual({ [SETTINGS]: changed });
	const redone: PlanResult | null = result.status === 'settings_changed' ? result.result : null;
	expect(redone && planOf(redone).settingsBefore).toBe(changed);
	await expect(
		target.installer.apply(planOf(redone!), { gitignoreLines: plan.gitignoreLines }),
	).resolves.toMatchObject({ status: 'applied', state: { status: 'installed' } });
	expect((await settingsOf(target))['model']).toBe('haiku');
});

test('should not duplicate entries when installing again or repeating an old confirmation', async (): Promise<void> => {
	const target: Project = await createProject({
		[SETTINGS]: await loadSettings('third-party'),
	});
	const first: ChangePlan = planOf(await target.installer.planInstall());
	await target.installer.apply(first, { gitignoreLines: first.gitignoreLines });
	const installed: Record<string, string> = await snapshot(target.folder);

	await expect(target.installer.planInstall()).resolves.toEqual({ status: 'nothing_to_do' });
	await expect(
		target.installer.apply(first, { gitignoreLines: first.gitignoreLines }),
	).resolves.toEqual({ status: 'settings_changed', result: { status: 'nothing_to_do' } });
	await expect(snapshot(target.folder)).resolves.toEqual(installed);

	await target.folder.remove(COLLECTOR);
	await install(target);
	await expect(snapshot(target.folder)).resolves.toEqual(installed);
	expect(ownHandlers(await settingsOf(target))).toHaveLength(HOOK_NAMES.length);
});

test('should report outdated and preview only the collector replacement when the collector is older', async (): Promise<void> => {
	const target: Project = await createProject({
		[SETTINGS]: await loadSettings('third-party'),
	});
	await install(target);
	const current: string = await readBundle();
	const old: string = current.replace(COLLECTOR_VERSION, OLD_VERSION);
	await target.folder.writeText(COLLECTOR, old);
	const before: Record<string, string> = await snapshot(target.folder);

	const state: MonitoringState = await target.installer.describe();
	expect(state).toEqual({
		status: 'outdated',
		installedVersion: OLD_VERSION,
		appVersion: COLLECTOR_VERSION,
		problems: [],
	});
	const plan: ChangePlan = planOf(await target.installer.planInstall());
	expect(plan).toMatchObject({
		kind: 'update',
		settings: null,
		files: [{ path: COLLECTOR, action: 'update' }],
		gitignoreLines: [],
	});
	await expect(snapshot(target.folder)).resolves.toEqual(before);

	await expect(
		target.installer.apply(plan, { gitignoreLines: plan.gitignoreLines }),
	).resolves.toMatchObject({ status: 'applied', state: { status: 'installed' } });
	await expect(snapshot(target.folder)).resolves.toEqual({ ...before, [COLLECTOR]: current });
});

for (const deleteHistory of [false, true]) {
	test(`should restore settings.json with identical third-party hooks when removing ${deleteHistory ? 'with' : 'without'} history deletion`, async (): Promise<void> => {
		const original: string = await loadSettings('third-party');
		const target: Project = await createProject({ [SETTINGS]: original });
		await install(target);
		await target.folder.writeText(EVENTS_FILE, '{}\n');
		const installed: Record<string, string> = await snapshot(target.folder);

		const plan: ChangePlan = planOf(await target.installer.planRemoval({ deleteHistory }));
		expect(linesOf(plan, 'added')).toEqual([]);
		await expect(snapshot(target.folder)).resolves.toEqual(installed);
		await expect(uninstall(target, deleteHistory)).resolves.toMatchObject({
			status: 'applied',
			state: { status: 'not_installed' },
		});

		const after: Record<string, string> = await snapshot(target.folder);
		expect(after[SETTINGS]).toBe(original);
		expect(after[COLLECTOR]).toBeUndefined();
		expect(after[EVENTS_FILE]).toBe(deleteHistory ? undefined : '{}\n');
		expect('agent-vision/events/' in after).toBe(!deleteHistory);
	});
}

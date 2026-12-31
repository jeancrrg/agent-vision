import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	createMemoryProjectFolder,
	type MemoryProjectFolder,
} from '../../../adapters/fs-memory/memory-project-folder';
import { pickProjectRoot } from '../../../application/install/project-setup';
import type {
	ApplyResult,
	PickRootResult,
	SetupPlanResult,
} from '../../../application/project-catalog';
import type { FolderGrant } from '../../../ports/folder-picker';
import { App } from '../../shell/app/app';
import {
	click,
	deferred,
	fakeCatalog,
	fakeSetup,
	listed,
	previewOf,
	readyResult,
	stubDialog,
	targetOf,
	type Deferred,
	type FakeCatalog,
	type FakeSetup,
} from '../../test-support';
import { texts } from '../../texts';

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const preview = (name: string = texts.setup.previewTitle): Promise<HTMLElement> =>
	screen.findByRole('article', { name });
const nameField = (): HTMLElement => screen.getByRole('textbox', { name: texts.setup.nameLabel });

async function add(setup: FakeSetup): Promise<FakeCatalog> {
	const catalog: FakeCatalog = fakeCatalog();
	catalog.pickRoot.mockResolvedValue({ status: 'selected', setup });
	window.location.hash = '#/';
	render(<App supported catalog={catalog} />);
	await click(button(texts.projects.add));
	return catalog;
}

async function removal(setup: FakeSetup): Promise<FakeCatalog> {
	const catalog: FakeCatalog = fakeCatalog(readyResult());
	catalog.pickRoot.mockResolvedValue({ status: 'selected', setup });
	window.location.hash = '#/p/p1/monitoramento';
	render(<App supported catalog={catalog} />);
	await click(await screen.findByRole('button', { name: texts.setup.remove }));
	return catalog;
}

const removalSetup = (result?: ApplyResult): FakeSetup =>
	fakeSetup({
		project: targetOf(),
		plan: { status: 'ready', preview: previewOf({ kind: 'remove', addedLines: [] }) },
		...(result ? { result } : {}),
	});

beforeAll(stubDialog);

afterEach(() => {
	window.location.hash = '';
});

describe('Setup preview', () => {
	it('should show only the folder name, the files and the lines to add, without writing', async () => {
		const settings: string =
			'{\n\t"env": { "API_TOKEN": "segredo-123" },\n\t"model": "modelo-privado"\n}\n';
		const disk: MemoryProjectFolder = createMemoryProjectFolder('meu-projeto', {
			'.claude/settings.local.json': settings,
		});
		const grant: FolderGrant = {
			name: 'meu-projeto',
			handle: 'meu-projeto',
			isSameFolder: () => Promise.resolve(false),
			hasAccess: () => Promise.resolve(true),
			requestAccess: () => Promise.resolve(true),
			child: () => Promise.resolve(null),
			isAvailable: () => Promise.resolve(true),
			open: () => disk,
		};
		const picked: PickRootResult = await pickProjectRoot({
			picker: { pick: () => Promise.resolve(grant), restore: () => null },
			collector: '// agent-vision collector 1.0.0\n',
			isAppStale: () => Promise.resolve(false),
			isReplaceable: () => Promise.resolve(false),
			findProject: () => Promise.resolve(null),
			saveProject: () => Promise.resolve(),
			forgetProject: () => Promise.resolve(),
		});
		const catalog: FakeCatalog = fakeCatalog();
		catalog.pickRoot.mockResolvedValue(picked);
		window.location.hash = '#/';
		render(<App supported catalog={catalog} />);

		await click(button(texts.projects.add));

		const card: HTMLElement = await preview();
		expect(card).toHaveTextContent(texts.setup.chosenFolder('meu-projeto'));
		expect(card).toHaveTextContent('agent-vision/collector.mjs');
		expect(card).toHaveTextContent('.claude/settings.local.json');
		expect(card).toHaveTextContent('Edit(/agent-vision/**)');
		expect(card).not.toHaveTextContent('segredo-123');
		expect(card).not.toHaveTextContent('modelo-privado');
		await expect(disk.readText('.claude/settings.local.json')).resolves.toBe(settings);
		await expect(disk.list('agent-vision')).resolves.toEqual([]);
	});

	it('should focus the preview and write nothing before confirmation', async () => {
		const setup: FakeSetup = fakeSetup();

		await add(setup);

		expect(await preview()).toHaveFocus();
		expect(nameField()).toHaveValue('meu-projeto');
		expect(screen.getByText(texts.setup.permissionNote)).toBeVisible();
		expect(setup.apply).not.toHaveBeenCalled();
	});

	it('should ask for the name before applying when it is blank', async () => {
		const setup: FakeSetup = fakeSetup();
		await add(setup);
		await preview();
		fireEvent.change(nameField(), { target: { value: '   ' } });

		await click(button(texts.setup.configure));

		expect(screen.getByRole('alert')).toHaveTextContent(texts.setup.nameRequired);
		expect(nameField()).toHaveFocus();
		expect(setup.apply).not.toHaveBeenCalled();
	});

	it('should inform that open sessions are not recorded when it concludes', async () => {
		const setup: FakeSetup = fakeSetup();
		await add(setup);
		await preview();

		await click(button(texts.setup.configure));

		expect(
			await screen.findByRole('heading', { level: 2, name: texts.setup.doneTitle }),
		).toHaveFocus();
		expect(screen.getByText(/já estavam abertas não são registradas/)).toBeVisible();
		expect(setup.apply).toHaveBeenCalledExactlyOnceWith('meu-projeto');
	});

	it('should apply only once when confirmed again while applying', async () => {
		const setup: FakeSetup = fakeSetup();
		setup.apply.mockReturnValue(new Promise<ApplyResult>(() => undefined));
		await add(setup);
		await preview();

		await click(button(texts.setup.configure));
		await click(button(texts.setup.configure));

		expect(setup.apply).toHaveBeenCalledOnce();
		expect(button(texts.setup.configure)).toBeDisabled();
	});

	it('should write nothing and leave without error when cancelled', async () => {
		const setup: FakeSetup = fakeSetup();
		await add(setup);
		await preview();

		await click(button(texts.setup.cancel));

		expect(window.location.hash).toBe('#/');
		expect(setup.apply).not.toHaveBeenCalled();
		expect(setup.release).toHaveBeenCalled();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('should show no error and keep the project unlisted when the folder picker is cancelled', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		window.location.hash = '#/';
		render(<App supported catalog={catalog} />);

		await click(button(texts.projects.add));

		expect(window.location.hash).toBe('#/');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
	});

	it('should return the focus to the enabled button without message when writing is denied', async () => {
		const pending: Deferred<ApplyResult> = deferred<ApplyResult>();
		const setup: FakeSetup = fakeSetup();
		setup.apply.mockReturnValue(pending.promise);
		await add(setup);
		await preview();
		await click(button(texts.setup.configure));

		await act(async () => {
			pending.resolve({ status: 'access_denied' });
			await pending.promise;
		});

		expect(button(texts.setup.configure)).toBeEnabled();
		expect(button(texts.setup.configure)).toHaveFocus();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.queryByText(texts.setup.doneTitle)).not.toBeInTheDocument();
	});

	it('should warn and show a new preview when the files changed after the preview', async () => {
		const setup: FakeSetup = fakeSetup({ result: { status: 'settings_changed' } });
		await add(setup);
		await preview();

		await click(button(texts.setup.configure));

		expect(await preview()).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent(texts.setup.settingsChanged);
		expect(screen.getByRole('alert')).toHaveFocus();
		expect(setup.planInstall).toHaveBeenCalledTimes(2);
	});

	it.each<[string, ApplyResult, string]>([
		[
			'is incomplete',
			{ status: 'incomplete', path: null, backupKept: false },
			texts.setup.incompleteInstall,
		],
		[
			'cannot be verified',
			{ status: 'verification_failed', path: 'agent-vision/x', backupKept: true },
			texts.setup.unverified('agent-vision/x'),
		],
		['finds a newer site', { status: 'stale_app' }, texts.setup.stale],
	])(
		'should explain the problem when applying %s',
		async (_case: string, result: ApplyResult, text: string) => {
			await add(fakeSetup({ result }));
			await preview();

			await click(button(texts.setup.configure));

			expect(await screen.findByRole('alert')).toHaveTextContent(text);
		},
	);

	it('should show a generic error when applying fails', async () => {
		const setup: FakeSetup = fakeSetup();
		setup.apply.mockRejectedValue(new Error('detalhe'));
		await add(setup);
		await preview();

		await click(button(texts.setup.configure));

		expect(await screen.findByRole('alert')).toHaveTextContent(texts.projects.genericError);
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
	});

	it.each<[string, SetupPlanResult, string]>([
		[
			'the settings are invalid',
			{ status: 'invalid_settings', line: 3, message: 'vírgula sobrando' },
			texts.setup.invalidSettings(3, 'vírgula sobrando'),
		],
		['the settings are not UTF-8', { status: 'invalid_encoding' }, texts.setup.invalidEncoding],
		[
			'there is foreign content',
			{ status: 'foreign_content', names: ['agent-vision/a', 'agent-vision/b'] },
			texts.setup.foreignContent('agent-vision/a, agent-vision/b'),
		],
		[
			'the folder is another one',
			{ status: 'other_folder' },
			texts.setup.otherFolder('meu-projeto'),
		],
		[
			'a previous backup exists',
			{ status: 'backup_exists', path: 'agent-vision/settings.local.json.bak' },
			texts.setup.backupExists,
		],
	])(
		'should explain the reason and offer to retry when %s',
		async (_case: string, plan: SetupPlanResult, text: string) => {
			const setup: FakeSetup = fakeSetup({ plan });

			await add(setup);

			expect(await screen.findByRole('alert')).toHaveTextContent(text);
			expect(screen.queryByRole('button', { name: texts.setup.configure })).toBeNull();

			await click(button(texts.setup.retry));

			expect(setup.planInstall).toHaveBeenCalledTimes(2);
		},
	);

	it('should name the backup path and offer to copy it when a backup exists', async () => {
		await add(
			fakeSetup({
				plan: { status: 'backup_exists', path: 'agent-vision/settings.local.json.bak' },
			}),
		);

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'agent-vision/settings.local.json.bak',
		);
		expect(button(texts.kit.copyPath)).toBeVisible();
		expect(screen.getByRole('heading', { name: texts.setup.backupTitle })).toBeVisible();
	});

	it.each([
		['Adicionar à lista', null, texts.setup.addToList],
		['Abrir Ao vivo', targetOf(), texts.projects.openLive],
	])(
		'should say there is nothing to change and warn about the permission before "%s"',
		async (_case: string, project: ReturnType<typeof targetOf> | null, label: string) => {
			await add(
				fakeSetup({
					project,
					plan: {
						status: 'ready',
						preview: previewOf({ kind: 'nothing_to_do', addedLines: [], files: [] }),
					},
				}),
			);
			const card: HTMLElement = await preview();

			expect(within(card).getByText(texts.setup.nothingToDo)).toBeVisible();
			expect(card).toHaveTextContent(texts.setup.permissionNote);
			expect(within(card).getByRole('button', { name: label })).toBeEnabled();
		},
	);
});

describe('Setup removal', () => {
	it('should warn about the permission in the removal preview', async () => {
		await removal(removalSetup());

		const card: HTMLElement = await preview(texts.setup.removalTitle);

		expect(card).toHaveTextContent(texts.setup.permissionNote);
		expect(card).toHaveTextContent(texts.setup.closeSessions);
		expect(screen.getByRole('checkbox', { name: texts.setup.keepHistory })).toBeChecked();
	});

	it('should offer to reload when the open removal preview finds a newer site', async () => {
		const setup: FakeSetup = removalSetup({ status: 'stale_app' });
		await removal(setup);
		await preview(texts.setup.removalTitle);

		await click(button(texts.setup.remove));

		expect(await screen.findByRole('button', { name: texts.setup.reload })).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent('Nada foi apagado.');
		expect(screen.queryByRole('button', { name: texts.setup.remove })).not.toBeInTheDocument();
		expect(button(texts.projects.unlist)).toBeVisible();
	});

	it('should return the focus to the remove button when writing is denied', async () => {
		const pending: Deferred<ApplyResult> = deferred<ApplyResult>();
		const setup: FakeSetup = removalSetup();
		setup.apply.mockReturnValue(pending.promise);
		await removal(setup);
		await preview(texts.setup.removalTitle);
		await click(button(texts.setup.remove));

		await act(async () => {
			pending.resolve({ status: 'access_denied' });
			await pending.promise;
		});

		expect(button(texts.setup.remove)).toHaveFocus();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('should explain that the removal is incomplete when it fails midway', async () => {
		await removal(removalSetup({ status: 'incomplete', path: null, backupKept: true }));
		await preview(texts.setup.removalTitle);

		await click(button(texts.setup.remove));

		const alert: HTMLElement = await screen.findByRole('alert');
		expect(alert).toHaveTextContent(texts.setup.incompleteRemoval);
		expect(alert).toHaveTextContent(texts.setup.backupKept);
		expect(alert).toHaveTextContent(texts.setup.checkBackupBeforeRetry);
	});

	it('should plan again with the history choice and warn that it cannot be recovered', async () => {
		const setup: FakeSetup = removalSetup();
		await removal(setup);
		await preview(texts.setup.removalTitle);

		await click(screen.getByRole('checkbox', { name: texts.setup.keepHistory }));

		expect(screen.getByText(texts.setup.eraseWarning)).toBeVisible();
		expect(setup.planRemoval).toHaveBeenLastCalledWith({ deleteHistory: true });
	});

	it('should inform that the history was kept when the removal concludes', async () => {
		const catalog: FakeCatalog = await removal(removalSetup());
		catalog.list.mockResolvedValue([listed()]);
		await preview(texts.setup.removalTitle);

		await click(button(texts.setup.remove));

		expect(await screen.findByText(texts.setup.removedKeepingHistory)).toBeVisible();
		expect(vi.mocked(catalog.pickRoot)).toHaveBeenCalledOnce();
	});
});

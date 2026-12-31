import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import type { LiveFeed, LiveUpdate } from '../../../application/live-feed';
import {
	FolderMissingError,
	type OpenResult,
	type ProjectReauthorization,
} from '../../../application/project-catalog';
import { App } from '../../shell/app/app';
import {
	click,
	deferred,
	fakeCatalog,
	readyResult,
	stubDialog,
	targetOf,
	type Deferred,
	type FakeCatalog,
} from '../../test-support';
import { texts } from '../../texts';

type Confirm = Mock<ProjectReauthorization['confirm']>;

const missing: OpenResult = { status: 'folder_missing', name: 'loja', target: targetOf() };

const expired = (confirm: ProjectReauthorization['confirm']): OpenResult => ({
	status: 'access_required',
	reauthorization: { id: 'p1', name: 'loja', confirm },
});

async function show(catalog: FakeCatalog, route: string = 'resumo'): Promise<void> {
	window.location.hash = `#/p/p1/${route}`;
	await act(async () => {
		render(<App supported catalog={catalog} />);
		await Promise.resolve();
	});
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const heading = (level: number, name: string): HTMLElement =>
	screen.getByRole('heading', { level, name });
const backLink = (): HTMLElement =>
	screen.getByRole('link', { name: texts.screens.backToProjects });
const alerts = (): string[] =>
	screen.queryAllByRole('alert').map((item: HTMLElement) => item.textContent ?? '');
const content = (): HTMLElement | null => screen.queryByText(texts.screens.empty);
const gate = (): HTMLElement => screen.getByRole('main').firstElementChild as HTMLElement;

beforeAll(stubDialog);

afterEach(() => {
	window.location.hash = '';
});

describe('ProjectGate', () => {
	it('should display a loading status with a way back while the project is opened', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.open.mockReturnValue(new Promise<OpenResult>(() => undefined));

		await show(catalog);

		expect(screen.getByRole('status')).toHaveTextContent(texts.projects.opening);
		expect(heading(1, texts.screens.summary)).toBeVisible();
		expect(backLink()).toHaveAttribute('href', '#/');
		expect(content()).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		['ao-vivo', texts.screens.live],
		['resumo', texts.screens.summary],
		['monitoramento', texts.screens.monitoring],
	])(
		'should keep the screen of route %s closed when access expired',
		async (route: string, title: string) => {
			document.title = 'Agent Vision';
			await show(fakeCatalog(expired(vi.fn())), route);

			expect(heading(1, title)).toBeVisible();
			expect(document.title).toBe('Agent Vision');
			expect(button(texts.projects.reauthorize)).toBeVisible();
			expect(content()).not.toBeInTheDocument();
		},
	);

	it('should show the screen and mark the project as opened when it is ready', async () => {
		const catalog: FakeCatalog = fakeCatalog(readyResult());

		await show(catalog);

		expect(content()).toBeVisible();
		expect(catalog.markOpened).toHaveBeenCalledWith('p1');
		expect(gate()).not.toHaveFocus();
	});

	it('should show the screen when marking the project as opened fails', async () => {
		const catalog: FakeCatalog = fakeCatalog(readyResult());
		catalog.markOpened.mockRejectedValue(new Error('cheio'));

		await show(catalog);

		expect(content()).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('should offer to try again when the project cannot be opened', async () => {
		const catalog: FakeCatalog = fakeCatalog(readyResult());
		catalog.open.mockRejectedValueOnce(new Error('detalhe'));
		await show(catalog);

		expect(heading(2, texts.projects.errorTitle)).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent(texts.projects.genericError);
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();

		await click(button(texts.projects.retry));

		expect(content()).toBeVisible();
		expect(gate()).toHaveFocus();
	});

	it('should explain that the project does not exist with a single way back', async () => {
		await show(fakeCatalog({ status: 'not_found' }));

		expect(heading(2, texts.projects.notFoundTitle)).toBeVisible();
		expect(screen.getByText(texts.projects.notFound)).toBeVisible();
		expect(screen.getAllByRole('link', { name: texts.screens.backToProjects })).toHaveLength(1);
		const article: HTMLElement = screen.getByRole('article', {
			name: texts.projects.notFoundTitle,
		});
		expect(within(article).queryByRole('button')).not.toBeInTheDocument();
	});
});

describe('ProjectGate with expired access', () => {
	it('should display the warning naming the project without requesting access', async () => {
		const confirm: Confirm = vi.fn<ProjectReauthorization['confirm']>();

		await show(fakeCatalog(expired(confirm)));

		expect(screen.getByText(texts.projects.statuses.accessExpired)).toBeVisible();
		expect(alerts()).toEqual([texts.projects.expiredText('loja')]);
		expect(confirm).not.toHaveBeenCalled();
	});

	it('should restore the screen with one click and without asking for the root', async () => {
		const confirm: Confirm = vi.fn(() => Promise.resolve(true));
		const catalog: FakeCatalog = fakeCatalog(expired(confirm), readyResult());
		await show(catalog);

		await click(button(texts.projects.reauthorize));

		expect(confirm).toHaveBeenCalledOnce();
		expect(content()).toBeVisible();
		expect(gate()).toHaveFocus();
		expect(catalog.pickRoot).not.toHaveBeenCalled();
	});

	it('should stay on the warning without new error when access is denied', async () => {
		const confirm: Confirm = vi.fn(() => Promise.resolve(false));
		const catalog: FakeCatalog = fakeCatalog(expired(confirm));
		await show(catalog);

		await click(button(texts.projects.reauthorize));
		await click(button(texts.projects.reauthorize));

		expect(confirm).toHaveBeenCalledTimes(2);
		expect(catalog.open).toHaveBeenCalledOnce();
		expect(alerts()).toHaveLength(1);
	});

	it('should request access only once when clicked again while waiting', async () => {
		const pending: Deferred<boolean> = deferred<boolean>();
		const confirm: Confirm = vi.fn(() => pending.promise);
		await show(fakeCatalog(expired(confirm), readyResult()));

		await click(button(texts.projects.reauthorize));
		await click(button(texts.projects.reauthorize));

		expect(confirm).toHaveBeenCalledOnce();
		await act(async () => {
			pending.resolve(true);
			await pending.promise;
		});
		expect(content()).toBeVisible();
	});

	it('should display a generic error that goes away on a new try when releasing fails', async () => {
		const confirm: Confirm = vi.fn<ProjectReauthorization['confirm']>();
		confirm.mockRejectedValueOnce(new Error('detalhe')).mockResolvedValue(false);
		await show(fakeCatalog(expired(confirm)));

		await click(button(texts.projects.reauthorize));

		expect(alerts()).toContain(texts.projects.genericError);
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();

		await click(button(texts.projects.reauthorize));

		expect(alerts()).not.toContain(texts.projects.genericError);
	});

	it('should show the missing folder warning when releasing finds no folder', async () => {
		const confirm: Confirm = vi.fn(() => Promise.reject(new FolderMissingError()));
		await show(fakeCatalog(expired(confirm), missing));

		await click(button(texts.projects.reauthorize));

		expect(heading(2, texts.projects.missingTitle)).toBeVisible();
		expect(button(texts.projects.configureAgain)).toBeVisible();
		expect(button(texts.projects.unlist)).toBeVisible();
	});
});

describe('ProjectGate with a project that needs setup', () => {
	it('should offer to configure again or unlist when the folder is missing', async () => {
		const catalog: FakeCatalog = fakeCatalog(missing);
		await show(catalog);

		expect(screen.getByText(texts.projects.statuses.folderMissing)).toBeVisible();
		expect(alerts()).toEqual([texts.projects.missingText('loja')]);
		expect(button(texts.projects.unlist)).toBeEnabled();

		await click(button(texts.projects.configureAgain));

		expect(catalog.pickRoot).toHaveBeenCalledExactlyOnceWith(targetOf());
	});

	it.each<['old_access' | 'not_configured', string]>([
		['old_access', texts.projects.oldAccessTitle],
		['not_configured', texts.projects.unconfiguredTitle],
	])(
		'should offer to configure or unlist when setup is required for %s',
		async (reason: 'old_access' | 'not_configured', title: string) => {
			await show(
				fakeCatalog({
					status: 'setup_required',
					reason,
					name: 'loja',
					target: targetOf(),
				}),
			);

			expect(heading(2, title)).toBeVisible();
			expect(button(texts.projects.configure)).toBeEnabled();
			expect(button(texts.projects.unlist)).toBeEnabled();
		},
	);

	it('should explain the refusal and keep both actions when the folder is refused', async () => {
		const catalog: FakeCatalog = fakeCatalog(missing);
		catalog.pickRoot.mockResolvedValue({ status: 'other_project', name: 'api' });
		await show(catalog);

		await click(button(texts.projects.configureAgain));

		expect(alerts()).toContain(texts.setup.otherProject('api'));
		expect(button(texts.projects.unlist)).toBeEnabled();
	});
});

describe('ProjectGate reopening a project from a read error', () => {
	function failingFeed(): LiveFeed {
		return {
			subscribe: (listener: (update: LiveUpdate) => void): (() => void) => {
				listener({ status: 'error' });
				return (): void => undefined;
			},
		};
	}

	const failing = (): OpenResult =>
		readyResult(
			{ status: 'missing_collector', collectorAlert: 'missing_collector' },
			{ live: failingFeed() },
		);

	it('should keep the collector warnings and offer both actions on the error', async () => {
		await show(fakeCatalog(failing()), 'ao-vivo');

		expect(screen.getByText(texts.live.error)).toBeVisible();
		expect(screen.getByText(texts.monitoring.missingText)).toBeVisible();
		expect(button(texts.monitoring.restore)).toBeVisible();
		expect(button(texts.live.retry)).toBeVisible();
		expect(button(texts.live.reopen)).toBeVisible();
	});

	it.each<[string, OpenResult, string]>([
		['access expired', expired(vi.fn()), texts.projects.reauthorize],
		['the folder is gone', missing, texts.projects.configureAgain],
	])(
		'should check the access again when %s',
		async (_case: string, next: OpenResult, action: string) => {
			const catalog: FakeCatalog = fakeCatalog(failing(), next);
			await show(catalog, 'ao-vivo');

			await click(button(texts.live.reopen));

			expect(button(action)).toBeVisible();
			expect(catalog.open).toHaveBeenCalledTimes(2);
			expect(gate()).toHaveFocus();
		},
	);
});

describe('ProjectGate when the route changes to another project', () => {
	it('should drop the previous project state and mark the new one', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.open.mockImplementation((id: string) =>
			Promise.resolve(
				id === 'p1'
					? missing
					: { status: 'folder_missing', name: 'api', target: targetOf('p2', 'api') },
			),
		);
		catalog.pickRoot.mockResolvedValue({ status: 'global_folder' });
		await show(catalog);
		await click(button(texts.projects.configureAgain));
		expect(alerts()).toHaveLength(2);

		await act(async () => {
			window.location.hash = '#/p/p2/resumo';
			window.dispatchEvent(new PopStateEvent('popstate'));
			await Promise.resolve();
		});

		expect(await screen.findByText(texts.projects.missingText('api'))).toBeVisible();
		expect(alerts()).toHaveLength(1);
		expect(catalog.markOpened).toHaveBeenLastCalledWith('p2');
	});
});

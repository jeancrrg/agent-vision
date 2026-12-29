import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import type {
	OpenedProject,
	OpenResult,
	ProjectCatalog,
	ProjectReauthorization,
	RelinkResult,
} from '../../../application/project-catalog';
import { FolderMissingError } from '../../../application/project-catalog';
import { App } from '../../shell/app/app';

interface Deferred<T> {
	promise: Promise<T>;
	resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
	let resolve: (value: T) => void = () => undefined;
	const promise: Promise<T> = new Promise<T>((done: (value: T) => void) => {
		resolve = done;
	});
	return { promise, resolve };
}

interface Fake extends ProjectCatalog {
	open: Mock<ProjectCatalog['open']>;
	relink: Mock<ProjectCatalog['relink']>;
	remove: Mock<ProjectCatalog['remove']>;
	markOpened: Mock<ProjectCatalog['markOpened']>;
}

type Confirm = Mock<ProjectReauthorization['confirm']>;

const ready: OpenResult = {
	status: 'ready',
	project: { id: 'p1', name: 'loja', agentCount: 2, installer: {} as OpenedProject['installer'] },
};

const missing: OpenResult = { status: 'folder_missing', name: 'loja' };

const reauthorization = (confirm: ProjectReauthorization['confirm']): ProjectReauthorization => ({
	id: 'p1',
	name: 'loja',
	confirm,
});

const expired = (confirm: ProjectReauthorization['confirm']): OpenResult => ({
	status: 'access_required',
	reauthorization: reauthorization(confirm),
});

const selected = (confirm: ProjectReauthorization['confirm']): RelinkResult => ({
	status: 'selected',
	reauthorization: reauthorization(confirm),
});

function fakeCatalog(...results: OpenResult[]): Fake {
	const queue: OpenResult[] = [...results];
	return {
		list: vi.fn<ProjectCatalog['list']>(() => Promise.resolve([])),
		pick: vi.fn<ProjectCatalog['pick']>(() => Promise.resolve({ status: 'cancelled' })),
		open: vi.fn<ProjectCatalog['open']>(() =>
			Promise.resolve(queue.length > 1 ? queue.shift()! : queue[0]!),
		),
		relink: vi.fn<ProjectCatalog['relink']>(() => Promise.resolve({ status: 'cancelled' })),
		remove: vi.fn<ProjectCatalog['remove']>(() => Promise.resolve()),
		lastOpened: vi.fn<ProjectCatalog['lastOpened']>(() => Promise.resolve(null)),
		markOpened: vi.fn<ProjectCatalog['markOpened']>(() => Promise.resolve()),
	};
}

async function show(catalog: Fake, route: string = 'time'): Promise<void> {
	window.location.hash = `#/p/p1/${route}`;
	await act(async () => {
		render(<App supported catalog={catalog} />);
		await Promise.resolve();
	});
}

const click = async (element: HTMLElement): Promise<void> => {
	await act(async () => {
		fireEvent.click(element);
		await Promise.resolve();
	});
};

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const heading = (level: number, name: string): HTMLElement =>
	screen.getByRole('heading', { level, name });
const backLink = (): HTMLElement => screen.getByRole('link', { name: 'Voltar para Projetos' });
const dialog = (name: string): HTMLElement => screen.getByRole('alertdialog', { name });
const noDialog = (): void => {
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
};
const alerts = (): string[] =>
	screen.queryAllByRole('alert').map((item: HTMLElement) => item.textContent ?? '');
const content = (): HTMLElement | null => screen.queryByText('Esta tela ainda não tem conteúdo.');
const gate = (): HTMLElement => screen.getByRole('main').firstElementChild as HTMLElement;

beforeAll(() => {
	const proto: HTMLDialogElement = HTMLDialogElement.prototype;
	proto.showModal = function (this: HTMLDialogElement) {
		this.open = true;
	};
	proto.close = function (this: HTMLDialogElement) {
		this.open = false;
		this.dispatchEvent(new Event('close'));
	};
});

afterEach(() => {
	window.location.hash = '';
});

describe('ProjectGate', () => {
	it('should display a loading status with a way back while the project is opened', async () => {
		const catalog: Fake = fakeCatalog(ready);
		catalog.open.mockReturnValue(new Promise<OpenResult>(() => undefined));

		await show(catalog);

		expect(screen.getByRole('status')).toHaveTextContent('Abrindo o projeto…');
		expect(heading(1, 'Time')).toBeVisible();
		expect(backLink()).toHaveAttribute('href', '#/');
		expect(content()).not.toBeInTheDocument();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		['time', 'Time'],
		['ao-vivo', 'Ao vivo'],
		['historico', 'Histórico'],
		['sessao/s1', 'Sessão'],
		['resumo', 'Resumo do time'],
		['monitoramento', 'Monitoramento'],
	])(
		'should keep the screen of route %s closed when access expired',
		async (route: string, title: string) => {
			await show(fakeCatalog(expired(vi.fn())), route);

			expect(heading(1, title)).toBeVisible();
			expect(document.title).toBe(`${title} · agent-vision`);
			expect(button('Reautorizar')).toBeVisible();
			expect(content()).not.toBeInTheDocument();
		},
	);

	it('should show the screen and mark the project as opened when it is ready', async () => {
		const catalog: Fake = fakeCatalog(ready);

		await show(catalog);

		expect(content()).toBeVisible();
		expect(catalog.markOpened).toHaveBeenCalledWith('p1');
		expect(gate()).not.toHaveFocus();
	});

	it('should show the screen when marking the project as opened fails', async () => {
		const catalog: Fake = fakeCatalog(ready);
		catalog.markOpened.mockRejectedValue(new Error('cheio'));

		await show(catalog);

		expect(content()).toBeVisible();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('should offer to try again when the project cannot be opened', async () => {
		const catalog: Fake = fakeCatalog(ready);
		catalog.open.mockRejectedValueOnce(new Error('detalhe'));
		await show(catalog);

		expect(heading(2, 'Não foi possível abrir o projeto')).toBeVisible();
		expect(screen.getByText('Erro de leitura')).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		expect(backLink()).toBeVisible();

		await click(button('Tentar de novo'));

		expect(content()).toBeVisible();
		expect(catalog.open).toHaveBeenCalledTimes(2);
		expect(gate()).toHaveFocus();
	});

	it('should explain that the project does not exist with a single way back', async () => {
		await show(fakeCatalog({ status: 'not_found' }));

		expect(heading(2, 'Nenhum escritório aberto')).toBeVisible();
		expect(screen.getByText(/Projeto não encontrado neste navegador/)).toBeVisible();
		expect(screen.getAllByRole('link', { name: 'Voltar para Projetos' })).toHaveLength(1);
		const article: HTMLElement = screen.getByRole('article', {
			name: 'Nenhum escritório aberto',
		});
		expect(article.querySelector('img')).toHaveAttribute('alt', '');
		expect(within(article).queryByRole('button')).not.toBeInTheDocument();
	});
});

describe('ProjectGate with expired access', () => {
	it('should display the warning naming the project without requesting access', async () => {
		const confirm: Confirm = vi.fn<ProjectReauthorization['confirm']>();

		await show(fakeCatalog(expired(confirm)));

		expect(screen.getByText('Acesso expirado')).toBeVisible();
		expect(heading(2, 'O navegador fechou o acesso à pasta')).toBeVisible();
		expect(alerts()).toEqual([
			'A pasta .claude do projeto loja precisa ser autorizada de novo. É 1 clique.',
		]);
		expect(button('Reautorizar')).toBeEnabled();
		expect(backLink()).toBeVisible();
		expect(confirm).not.toHaveBeenCalled();
	});

	it('should open the screen with one click when access is granted', async () => {
		const confirm: Confirm = vi.fn(() => Promise.resolve(true));
		const catalog: Fake = fakeCatalog(expired(confirm), ready);
		await show(catalog);

		await click(button('Reautorizar'));

		expect(confirm).toHaveBeenCalledOnce();
		expect(content()).toBeVisible();
		expect(gate()).toHaveFocus();
		expect(catalog.relink).not.toHaveBeenCalled();
		noDialog();
	});

	it('should stay on the warning without error and allow another try when access is denied', async () => {
		const confirm: Confirm = vi.fn(() => Promise.resolve(false));
		const catalog: Fake = fakeCatalog(expired(confirm));
		await show(catalog);

		await click(button('Reautorizar'));
		await click(button('Reautorizar'));

		expect(confirm).toHaveBeenCalledTimes(2);
		expect(catalog.open).toHaveBeenCalledOnce();
		expect(alerts()).toHaveLength(1);
		expect(button('Reautorizar')).toBeVisible();
	});

	it('should request access only once when clicked again while waiting', async () => {
		const pending: Deferred<boolean> = deferred<boolean>();
		const confirm: Confirm = vi.fn(() => pending.promise);
		await show(fakeCatalog(expired(confirm), ready));

		await click(button('Reautorizar'));
		await click(button('Reautorizar'));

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

		await click(button('Reautorizar'));

		expect(alerts()).toContain('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();

		await click(button('Reautorizar'));

		expect(alerts()).not.toContain('Algo deu errado. Tente de novo.');
	});

	it('should show the missing folder warning when releasing finds no folder', async () => {
		const confirm: Confirm = vi.fn(() => Promise.reject(new FolderMissingError()));
		await show(fakeCatalog(expired(confirm), missing));

		await click(button('Reautorizar'));

		expect(heading(2, 'A pasta não está mais no lugar')).toBeVisible();
		expect(button('Escolher a pasta de novo')).toBeVisible();
		expect(button('Remover projeto')).toBeVisible();
		expect(screen.queryByText('Algo deu errado. Tente de novo.')).not.toBeInTheDocument();
	});
});

describe('ProjectGate with a missing folder', () => {
	it('should warn and offer to choose the folder again or remove the project', async () => {
		const catalog: Fake = fakeCatalog(missing);

		await show(catalog);

		expect(screen.getByText('Pasta não encontrada')).toBeVisible();
		expect(heading(2, 'A pasta não está mais no lugar')).toBeVisible();
		expect(alerts()).toEqual([
			'A pasta .claude do projeto loja foi movida ou apagada. Escolha a pasta de novo ou remova o projeto da lista.',
		]);
		expect(button('Escolher a pasta de novo')).toBeEnabled();
		expect(button('Remover projeto')).toBeEnabled();
		expect(backLink()).toBeVisible();
		expect(catalog.relink).not.toHaveBeenCalled();
		expect(catalog.remove).not.toHaveBeenCalled();
		noDialog();
	});

	it('should ask for confirmation with focus on the allow button when a folder is chosen', async () => {
		const confirm: Confirm = vi.fn<ProjectReauthorization['confirm']>();
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockResolvedValue(selected(confirm));
		await show(catalog);

		await click(button('Escolher a pasta de novo'));

		expect(catalog.relink).toHaveBeenCalledExactlyOnceWith('p1');
		expect(dialog('Liberar acesso')).toHaveTextContent(
			'A pasta escolhida passa a ser a do projeto loja.',
		);
		expect(button('Liberar acesso')).toHaveFocus();
		expect(confirm).not.toHaveBeenCalled();
	});

	it('should open the screen when access to the chosen folder is granted', async () => {
		const confirm: Confirm = vi.fn(() => Promise.resolve(true));
		const catalog: Fake = fakeCatalog(missing, ready);
		catalog.relink.mockResolvedValue(selected(confirm));
		await show(catalog);
		await click(button('Escolher a pasta de novo'));

		await click(button('Liberar acesso'));

		expect(confirm).toHaveBeenCalledOnce();
		expect(content()).toBeVisible();
		expect(gate()).toHaveFocus();
		noDialog();
	});

	it.each(['Cancelar', 'Fechar'])(
		'should not request access when "%s" is used in the confirmation',
		async (name: string) => {
			const confirm: Confirm = vi.fn<ProjectReauthorization['confirm']>();
			const catalog: Fake = fakeCatalog(missing);
			catalog.relink.mockResolvedValue(selected(confirm));
			await show(catalog);
			await click(button('Escolher a pasta de novo'));

			await click(within(dialog('Liberar acesso')).getByRole('button', { name }));

			noDialog();
			expect(confirm).not.toHaveBeenCalled();
			expect(alerts()).toHaveLength(1);
		},
	);

	it('should stay on the warning without error when access to the chosen folder is denied', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockResolvedValue(selected(() => Promise.resolve(false)));
		await show(catalog);
		await click(button('Escolher a pasta de novo'));

		await click(button('Liberar acesso'));

		noDialog();
		expect(alerts()).toHaveLength(1);
		expect(catalog.open).toHaveBeenCalledOnce();
	});

	it('should disable the confirmation and ignore closing while access is requested', async () => {
		const pending: Deferred<boolean> = deferred<boolean>();
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockResolvedValue(selected(() => pending.promise));
		await show(catalog);
		await click(button('Escolher a pasta de novo'));

		await click(button('Liberar acesso'));

		expect(button('Liberar acesso')).toBeDisabled();
		expect(button('Cancelar')).toBeDisabled();
		await click(button('Fechar'));
		expect(dialog('Liberar acesso')).toBeVisible();
		await act(async () => {
			pending.resolve(false);
			await pending.promise;
		});
		noDialog();
	});

	it('should display a generic error when releasing the chosen folder fails', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockResolvedValue(selected(() => Promise.reject(new Error('detalhe'))));
		await show(catalog);
		await click(button('Escolher a pasta de novo'));

		await click(button('Liberar acesso'));

		noDialog();
		expect(alerts()).toContain('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
	});

	it.each<[string, RelinkResult, string]>([
		[
			'is not .claude',
			{ status: 'wrong_folder', folderName: 'loja' },
			'A pasta "loja" não foi aceita e nada dela foi lido',
		],
		[
			'is the global one',
			{ status: 'global_folder' },
			'Esta é a .claude global do seu usuário e não foi aceita.',
		],
		[
			'belongs to another project',
			{ status: 'other_project', name: 'api' },
			'Essa pasta já é do projeto api.',
		],
	])(
		'should explain the refusal and keep both actions when the folder %s',
		async (_case: string, result: RelinkResult, text: string) => {
			const catalog: Fake = fakeCatalog(missing);
			catalog.relink.mockResolvedValueOnce(result);
			await show(catalog);

			await click(button('Escolher a pasta de novo'));

			noDialog();
			expect(alerts()).toEqual([
				expect.stringContaining('foi movida ou apagada'),
				expect.stringContaining(text),
			]);
			expect(button('Remover projeto')).toBeEnabled();

			await click(button('Escolher a pasta de novo'));

			expect(alerts()).toHaveLength(1);
		},
	);

	it('should show no extra message when the folder picker is cancelled', async () => {
		const catalog: Fake = fakeCatalog(missing);
		await show(catalog);

		await click(button('Escolher a pasta de novo'));
		await click(button('Escolher a pasta de novo'));

		expect(catalog.relink).toHaveBeenCalledTimes(2);
		expect(alerts()).toHaveLength(1);
		noDialog();
	});

	it('should ignore both actions while the folder picker is open', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockReturnValue(new Promise<RelinkResult>(() => undefined));
		await show(catalog);

		await click(button('Escolher a pasta de novo'));
		await click(button('Escolher a pasta de novo'));
		await click(button('Remover projeto'));

		expect(catalog.relink).toHaveBeenCalledOnce();
		noDialog();
	});

	it('should display a generic error when choosing the folder fails', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockRejectedValue(new Error('detalhe'));
		await show(catalog);

		await click(button('Escolher a pasta de novo'));

		expect(alerts()).toContain('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		noDialog();
	});

	it('should ask before removing, saying that no file is deleted', async () => {
		const catalog: Fake = fakeCatalog(missing);
		await show(catalog);

		await click(button('Remover projeto'));

		expect(dialog('Remover projeto')).toHaveTextContent(
			'O projeto loja sai da lista deste navegador. Nenhum arquivo será apagado, e o monitoramento instalado continua no projeto.',
		);
		expect(button('Cancelar')).toHaveFocus();
		expect(catalog.remove).not.toHaveBeenCalled();
	});

	it.each(['Cancelar', 'Fechar'])(
		'should keep the project when "%s" is used in the removal dialog',
		async (name: string) => {
			const catalog: Fake = fakeCatalog(missing);
			await show(catalog);
			await click(button('Remover projeto'));

			await click(within(dialog('Remover projeto')).getByRole('button', { name }));

			noDialog();
			expect(catalog.remove).not.toHaveBeenCalled();
			expect(heading(2, 'A pasta não está mais no lugar')).toBeVisible();
		},
	);

	it('should remove the project and go to the projects screen when confirmed', async () => {
		const catalog: Fake = fakeCatalog(missing);
		await show(catalog);
		await click(button('Remover projeto'));

		await click(button('Remover da lista'));

		expect(catalog.remove).toHaveBeenCalledExactlyOnceWith('p1');
		expect(
			await screen.findByRole('heading', { level: 1, name: 'Escolha um escritório' }),
		).toBeVisible();
		expect(window.location.hash).toBe('#/');
	});

	it('should disable the removal dialog and ignore closing while removing', async () => {
		const pending: Deferred<void> = deferred<void>();
		const catalog: Fake = fakeCatalog(missing);
		catalog.remove.mockReturnValue(pending.promise);
		await show(catalog);
		await click(button('Remover projeto'));

		await click(button('Remover da lista'));

		expect(button('Remover da lista')).toBeDisabled();
		expect(button('Cancelar')).toBeDisabled();
		await click(button('Fechar'));
		expect(dialog('Remover projeto')).toBeVisible();
		await act(async () => {
			pending.resolve();
			await pending.promise;
		});
	});

	it('should stay on the warning with a generic error when removing fails', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.remove.mockRejectedValue(new Error('detalhe'));
		await show(catalog);
		await click(button('Remover projeto'));

		await click(button('Remover da lista'));

		noDialog();
		expect(alerts()).toContain('Algo deu errado. Tente de novo.');
		expect(window.location.hash).toBe('#/p/p1/time');
	});
});

describe('ProjectGate when the route changes to another project', () => {
	it('should drop the previous project state and mark the new one', async () => {
		const catalog: Fake = fakeCatalog(missing);
		catalog.relink.mockResolvedValue({ status: 'global_folder' });
		catalog.open.mockImplementation((id: string) =>
			Promise.resolve(
				id === 'p1' ? missing : { status: 'folder_missing' as const, name: 'api' },
			),
		);
		await show(catalog);
		await click(button('Escolher a pasta de novo'));
		expect(alerts()).toHaveLength(2);

		await act(async () => {
			window.location.hash = '#/p/p2/time';
			window.dispatchEvent(new PopStateEvent('popstate'));
			await Promise.resolve();
		});

		expect(await screen.findByText(/do projeto api foi movida/)).toBeVisible();
		expect(alerts()).toHaveLength(1);
		expect(catalog.markOpened).toHaveBeenLastCalledWith('p2');
	});
});

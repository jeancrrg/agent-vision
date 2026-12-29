import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import { beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import type {
	AddResult,
	OpenedProject,
	OpenResult,
	PickResult,
	ProjectCatalog,
	ProjectEntry,
	ProjectReauthorization,
	ProjectSelection,
} from '../../../application/project-catalog';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import { Projects } from './projects';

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
	list: Mock<ProjectCatalog['list']>;
	pick: Mock<ProjectCatalog['pick']>;
	open: Mock<ProjectCatalog['open']>;
}

const opened = (id: string): OpenResult => ({
	status: 'ready',
	project: { id, name: id, agentCount: 2, installer: {} as OpenedProject['installer'] },
});

function fakeCatalog(entries: ProjectEntry[] = []): Fake {
	return {
		list: vi.fn<ProjectCatalog['list']>(() => Promise.resolve([...entries])),
		pick: vi.fn<ProjectCatalog['pick']>(() => Promise.resolve({ status: 'cancelled' })),
		open: vi.fn<ProjectCatalog['open']>((id: string) => Promise.resolve(opened(id))),
		relink: vi.fn<ProjectCatalog['relink']>(),
		remove: vi.fn<ProjectCatalog['remove']>(),
		lastOpened: vi.fn<ProjectCatalog['lastOpened']>(() => Promise.resolve(null)),
		markOpened: vi.fn<ProjectCatalog['markOpened']>(() => Promise.resolve()),
	};
}

function Destination(): React.JSX.Element {
	const { id } = useParams();
	return <p>monitoramento de {id}</p>;
}

function show(value: ProjectsValue): void {
	const router: ReturnType<typeof createMemoryRouter> = createMemoryRouter([
		{ path: '/', element: <Projects /> },
		{ path: '/p/:id/monitoramento', element: <Destination /> },
	]);
	render(
		<ProjectsContext value={value}>
			<RouterProvider router={router} />
		</ProjectsContext>,
	);
}

const click = async (element: HTMLElement): Promise<void> => {
	await act(async () => {
		fireEvent.click(element);
		await Promise.resolve();
	});
};

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const openOffice = (): Promise<void> => click(button('Abrir escritório'));
const nameDialog = (): HTMLElement => screen.getByRole('dialog', { name: 'Adicionar projeto' });
const nameField = (): HTMLElement => screen.getByRole('textbox', { name: 'Nome do projeto' });
const noDialog = (): void => {
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
};
const noAlert = (): void => {
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
};
const type = (value: string): void => {
	fireEvent.change(nameField(), { target: { value } });
};

function selectionAdding(add: ProjectSelection['add']): PickResult {
	return { status: 'selected', selection: { add } };
}

function accessRequired(confirm: ProjectReauthorization['confirm']): PickResult {
	return {
		status: 'access_required',
		reauthorization: { id: 'p1', name: 'loja', confirm },
	};
}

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

describe('Projects screen states', () => {
	it('should display the title, the building and the open action', async () => {
		show({ catalog: fakeCatalog() });

		expect(
			await screen.findByRole('heading', { level: 1, name: 'Escolha um escritório' }),
		).toBeVisible();
		expect(screen.getByText(/Cada projeto é um andar/)).toBeVisible();
		expect(screen.getByRole('img', { name: 'Prédio com um andar por projeto' })).toBeVisible();
		expect(button('Abrir escritório')).toBeEnabled();
		expect(
			screen.getByText('Escolha a pasta .claude de um projeto com Claude Code.'),
		).toBeVisible();
		expect(document.title).toBe('Projetos · agent-vision');
		noDialog();
	});

	it('should display a loading message while the projects are read', () => {
		const catalog: Fake = fakeCatalog();
		catalog.list.mockReturnValue(new Promise<ProjectEntry[]>(() => undefined));
		show({ catalog });

		expect(screen.getByText('Carregando projetos…')).toBeVisible();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
		expect(screen.queryByText(/Nenhum projeto ainda/)).not.toBeInTheDocument();
	});

	it('should display an empty message when there is no project', async () => {
		show({ catalog: fakeCatalog() });

		expect(await screen.findByText(/Nenhum projeto ainda/)).toBeVisible();
		expect(screen.queryByText('Carregando projetos…')).not.toBeInTheDocument();
		expect(screen.queryByRole('list', { name: 'Seus projetos' })).not.toBeInTheDocument();
	});

	it('should display an error when the projects cannot be read', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.list.mockRejectedValue(new Error('detalhe técnico'));
		show({ catalog });

		expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado.');
		expect(screen.queryByText('detalhe técnico')).not.toBeInTheDocument();
		expect(button('Abrir escritório')).toBeEnabled();
	});

	it('should display one floor per project with the newest on top', async () => {
		show({
			catalog: fakeCatalog([
				{ id: 'a', name: 'blog' },
				{ id: 'b', name: 'api' },
				{ id: 'c', name: 'loja' },
			]),
		});

		const list: HTMLElement = await screen.findByRole('list', { name: 'Seus projetos' });
		const cards: HTMLElement[] = within(list).getAllByRole('article');

		expect(cards.map((card: HTMLElement) => card.textContent)).toEqual([
			expect.stringContaining('3ºloja'),
			expect.stringContaining('2ºapi'),
			expect.stringContaining('1ºblog'),
		]);
		expect(await within(cards[0]!).findByText('2 agentes')).toBeVisible();
	});

	it('should display a hostile project name as text', async () => {
		const name: string = '<img src=x onerror=alert(1)>';
		show({ catalog: fakeCatalog([{ id: 'a', name }]) });

		expect(await screen.findByRole('heading', { level: 2, name })).toHaveTextContent(name);
		expect(screen.getAllByRole('img')).toHaveLength(1);
	});

	it('should display only the demo project when there is no catalog', () => {
		show({
			demo: {
				id: 'demo',
				name: 'projeto-demo',
				agentCount: 3,
				installer: {} as OpenedProject['installer'],
			},
		});

		const card: HTMLElement = screen.getByRole('article', { name: 'projeto-demo' });
		expect(card).toHaveTextContent('Demonstração');
		expect(card).toHaveTextContent('3 agentes');
		expect(screen.getByText(/guardado só na memória/)).toBeVisible();
		expect(screen.queryByRole('button', { name: 'Abrir escritório' })).not.toBeInTheDocument();
	});
});

describe('Projects screen adding a project', () => {
	it('should ask for a name in a focused dialog without adding anything', async () => {
		const catalog: Fake = fakeCatalog();
		const add: Mock<ProjectSelection['add']> = vi.fn<ProjectSelection['add']>();
		catalog.pick.mockResolvedValue(selectionAdding(add));
		show({ catalog });

		await openOffice();

		expect(nameDialog()).toBeVisible();
		expect(nameField()).toHaveFocus();
		expect(nameField()).toBeRequired();
		expect(add).not.toHaveBeenCalled();
	});

	it('should add with the trimmed name and show the project in the list', async () => {
		const entries: ProjectEntry[] = [];
		const catalog: Fake = fakeCatalog();
		catalog.list.mockImplementation(() => Promise.resolve([...entries]));
		const add: Mock<ProjectSelection['add']> = vi.fn<ProjectSelection['add']>(
			(name: string) => {
				entries.push({ id: 'p1', name });
				return Promise.resolve<AddResult>({ status: 'added', id: 'p1', agentCount: 2 });
			},
		);
		catalog.pick.mockResolvedValue(selectionAdding(add));
		show({ catalog });
		await openOffice();
		type('  loja  ');

		await click(button('Adicionar'));

		expect(add).toHaveBeenCalledExactlyOnceWith('loja');
		expect(await screen.findByRole('article', { name: 'loja' })).toBeVisible();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
		noDialog();
		noAlert();
	});

	it.each(['', '   '])('should not add when the name is "%s"', async (name: string) => {
		const catalog: Fake = fakeCatalog();
		const add: Mock<ProjectSelection['add']> = vi.fn<ProjectSelection['add']>();
		catalog.pick.mockResolvedValue(selectionAdding(add));
		show({ catalog });
		await openOffice();
		type(name);

		await click(button('Adicionar'));

		expect(add).not.toHaveBeenCalled();
		expect(nameDialog()).toBeVisible();
		expect(nameField()).toBeInvalid();
	});

	it('should disable the dialog and ignore closing while saving', async () => {
		const catalog: Fake = fakeCatalog();
		const pending: Deferred<AddResult> = deferred<AddResult>();
		catalog.pick.mockResolvedValue(selectionAdding(() => pending.promise));
		show({ catalog });
		await openOffice();
		type('loja');

		await click(button('Adicionar'));

		expect(button('Adicionar')).toBeDisabled();
		expect(button('Cancelar')).toBeDisabled();
		expect(nameField()).toHaveAttribute('readonly');
		await click(button('Fechar'));
		expect(nameDialog()).toBeVisible();

		await act(async () => {
			pending.resolve({ status: 'added', id: 'p1', agentCount: 1 });
			await pending.promise;
		});
		noDialog();
	});

	it.each(['Cancelar', 'Fechar'])(
		'should add nothing and show no error when "%s" is used',
		async (name: string) => {
			const catalog: Fake = fakeCatalog();
			const add: Mock<ProjectSelection['add']> = vi.fn<ProjectSelection['add']>();
			catalog.pick.mockResolvedValue(selectionAdding(add));
			show({ catalog });
			await openOffice();
			type('loja');

			await click(button(name));

			noDialog();
			noAlert();
			expect(add).not.toHaveBeenCalled();
			await openOffice();
			expect(nameField()).toHaveValue('');
		},
	);

	it('should add nothing and show no error when the picker is cancelled', async () => {
		const catalog: Fake = fakeCatalog();
		show({ catalog });
		await screen.findByText(/Nenhum projeto ainda/);

		await openOffice();

		noDialog();
		noAlert();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
		expect(screen.getByText(/Nenhum projeto ainda/)).toBeVisible();
		await openOffice();
		expect(catalog.pick).toHaveBeenCalledTimes(2);
	});

	it('should show no error when the permission is denied on confirmation', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(
			selectionAdding(() => Promise.resolve({ status: 'cancelled' })),
		);
		show({ catalog });
		await openOffice();
		type('loja');

		await click(button('Adicionar'));

		noDialog();
		noAlert();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
	});

	it('should explain which folder to choose when the folder is refused', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValueOnce({ status: 'wrong_folder', folderName: 'meu-projeto' });
		show({ catalog });

		await openOffice();

		const alert: HTMLElement = screen.getByRole('alert');
		expect(alert).toHaveTextContent('A pasta "meu-projeto" não foi aceita');
		expect(alert).toHaveTextContent('nada dela foi lido');
		expect(alert).toHaveTextContent('Escolha a pasta .claude que fica dentro do seu projeto');
		noDialog();

		await openOffice();
		noAlert();
	});

	it('should explain that the global folder is refused when it is chosen', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValueOnce({ status: 'global_folder' });
		show({ catalog });
		await screen.findByText(/Nenhum projeto ainda/);

		await openOffice();

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Esta é a .claude global do seu usuário e não foi aceita. Nada dela foi aberto nem guardado. Escolha a pasta .claude que fica dentro do seu projeto.',
		);
		noDialog();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
		expect(button('Abrir escritório')).toBeEnabled();

		await openOffice();
		noAlert();
	});

	it('should warn where to create agents when none is found', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(
			selectionAdding(() => Promise.resolve({ status: 'added', id: 'p1', agentCount: 0 })),
		);
		show({ catalog });
		await openOffice();
		type('loja');

		await click(button('Adicionar'));

		expect(screen.getByRole('status')).toHaveTextContent(
			'Nenhum agente encontrado em loja. Crie cada agente como um arquivo .md em .claude/agents/',
		);
		noAlert();
	});

	it('should display a generic error when picking fails', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockRejectedValue(new Error('detalhe'));
		show({ catalog });

		await openOffice();

		expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		noDialog();
	});

	it('should display a generic error when adding fails', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(selectionAdding(() => Promise.reject(new Error('detalhe'))));
		show({ catalog });
		await openOffice();
		type('loja');

		await click(button('Adicionar'));

		expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		noDialog();
	});

	it('should open the picker only once when clicked again while picking', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockReturnValue(new Promise<PickResult>(() => undefined));
		show({ catalog });

		await openOffice();
		await openOffice();

		expect(catalog.pick).toHaveBeenCalledOnce();
	});

	it('should open the existing project when the folder was already added', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue({ status: 'existing', id: 'p 1' });
		show({ catalog });

		await openOffice();

		expect(await screen.findByText('monitoramento de p 1')).toBeVisible();
	});
});

describe('Projects screen releasing access to an added folder', () => {
	const dialog = (): HTMLElement => screen.getByRole('alertdialog', { name: 'Liberar acesso' });

	it('should ask for confirmation naming the project without requesting access', async () => {
		const catalog: Fake = fakeCatalog();
		const confirm: Mock<ProjectReauthorization['confirm']> =
			vi.fn<ProjectReauthorization['confirm']>();
		catalog.pick.mockResolvedValue(accessRequired(confirm));
		show({ catalog });

		await openOffice();

		expect(dialog()).toHaveTextContent('O projeto loja já foi adicionado.');
		expect(button('Liberar acesso')).toHaveFocus();
		expect(confirm).not.toHaveBeenCalled();
	});

	it('should open the project when access is granted', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(accessRequired(() => Promise.resolve(true)));
		show({ catalog });
		await openOffice();

		await click(button('Liberar acesso'));

		expect(await screen.findByText('monitoramento de p1')).toBeVisible();
	});

	it('should stay on the screen without error when access is denied', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(accessRequired(() => Promise.resolve(false)));
		show({ catalog });
		await openOffice();

		await click(button('Liberar acesso'));

		noDialog();
		noAlert();
		expect(button('Abrir escritório')).toBeVisible();
	});

	it.each(['Cancelar', 'Fechar'])(
		'should not request access when "%s" is used',
		async (name: string) => {
			const catalog: Fake = fakeCatalog();
			const confirm: Mock<ProjectReauthorization['confirm']> =
				vi.fn<ProjectReauthorization['confirm']>();
			catalog.pick.mockResolvedValue(accessRequired(confirm));
			show({ catalog });
			await openOffice();

			await click(button(name));

			noDialog();
			noAlert();
			expect(confirm).not.toHaveBeenCalled();
		},
	);

	it('should disable the actions and ignore closing while access is requested', async () => {
		const catalog: Fake = fakeCatalog();
		const pending: Deferred<boolean> = deferred<boolean>();
		catalog.pick.mockResolvedValue(accessRequired(() => pending.promise));
		show({ catalog });
		await openOffice();

		await click(button('Liberar acesso'));

		expect(button('Liberar acesso')).toBeDisabled();
		expect(button('Cancelar')).toBeDisabled();
		await click(button('Fechar'));
		expect(dialog()).toBeVisible();
		await act(async () => {
			pending.resolve(false);
			await pending.promise;
		});
		noDialog();
	});

	it('should display a generic error when releasing access fails', async () => {
		const catalog: Fake = fakeCatalog();
		catalog.pick.mockResolvedValue(accessRequired(() => Promise.reject(new Error('detalhe'))));
		show({ catalog });
		await openOffice();

		await click(button('Liberar acesso'));

		expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado.');
		noDialog();
	});
});

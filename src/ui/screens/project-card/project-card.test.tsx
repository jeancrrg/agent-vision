import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type {
	OpenedProject,
	OpenResult,
	ProjectCatalog,
} from '../../../application/project-catalog';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import { ProjectCard } from './project-card';

const project: OpenedProject = {
	id: 'a/b',
	name: 'loja',
	agentCount: 6,
	installer: {} as OpenedProject['installer'],
};

function catalogOpening(open: ProjectCatalog['open']): ProjectCatalog {
	return {
		list: vi.fn(),
		pick: vi.fn(),
		open,
		relink: vi.fn(),
		remove: vi.fn(),
		lastOpened: vi.fn(),
		markOpened: vi.fn(),
	};
}

function show(value: ProjectsValue, badge?: string): HTMLElement {
	render(
		<MemoryRouter>
			<ProjectsContext value={value}>
				<ProjectCard id="a/b" name="loja" floor={3} badge={badge} />
			</ProjectsContext>
		</MemoryRouter>,
	);
	return screen.getByRole('article', { name: 'loja' });
}

const resolving = (result: OpenResult): ProjectsValue => ({
	catalog: catalogOpening(() => Promise.resolve(result)),
});

describe('ProjectCard', () => {
	it('should display the floor, the name and a loading detail while the folder is checked', () => {
		const card: HTMLElement = show({
			catalog: catalogOpening(() => new Promise<OpenResult>(() => undefined)),
		});

		expect(card).toHaveTextContent('3º');
		expect(screen.getByRole('heading', { level: 2, name: 'loja' })).toBeVisible();
		expect(card).toHaveTextContent('verificando a pasta…');
	});

	it.each([
		[0, '0 agentes'],
		[1, '1 agente'],
		[6, '6 agentes'],
	])('should display the agent count when it is %i', async (agentCount: number, text: string) => {
		show(resolving({ status: 'ready', project: { ...project, agentCount } }));

		expect(await screen.findByText(text)).toBeVisible();
	});

	it.each<[string, OpenResult]>([
		[
			'permissão da pasta expirou',
			{
				status: 'access_required',
				reauthorization: { id: 'a/b', name: 'loja', confirm: vi.fn() },
			},
		],
		['pasta não encontrada', { status: 'folder_missing', name: 'loja' }],
		['não foi possível ler a pasta', { status: 'not_found' }],
	])(
		'should display "%s" when the project cannot be opened',
		async (text: string, result: OpenResult) => {
			show(resolving(result));

			expect(await screen.findByText(text)).toBeVisible();
			expect(screen.queryByRole('button')).not.toBeInTheDocument();
			expect(screen.getByRole('link', { name: 'Configurar monitoramento' })).toBeVisible();
		},
	);

	it('should display that the folder cannot be read when opening fails', async () => {
		const open: Mock<ProjectCatalog['open']> = vi
			.fn<ProjectCatalog['open']>()
			.mockRejectedValue(new Error('falha'));
		show({ catalog: catalogOpening(open) });

		expect(await screen.findByText('não foi possível ler a pasta')).toBeVisible();
		expect(screen.queryByText('falha')).not.toBeInTheDocument();
		expect(open).toHaveBeenCalledWith('a/b');
	});

	it('should link to the monitoring screen with an encoded id and a description', async () => {
		show(resolving({ status: 'ready', project }));
		await screen.findByText('6 agentes');

		const link: HTMLElement = screen.getByRole('link', { name: 'Configurar monitoramento' });

		expect(link).toHaveAttribute('href', '/p/a%2Fb/monitoramento');
		expect(link).toHaveAccessibleDescription('loja 6 agentes');
	});

	it('should display the badge when one is given', async () => {
		const card: HTMLElement = show(resolving({ status: 'ready', project }), 'Demonstração');
		await screen.findByText('6 agentes');

		expect(card).toHaveTextContent('Demonstração');
	});

	it('should use the demo project without opening the catalog', () => {
		const open: Mock<ProjectCatalog['open']> = vi.fn<ProjectCatalog['open']>();
		const card: HTMLElement = show({
			catalog: catalogOpening(open),
			demo: { ...project, agentCount: 2 },
		});

		expect(card).toHaveTextContent('2 agentes');
		expect(card).not.toHaveTextContent('Demonstração');
		expect(open).not.toHaveBeenCalled();
	});
});

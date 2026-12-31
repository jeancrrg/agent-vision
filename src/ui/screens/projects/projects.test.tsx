import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ListedProject } from '../../../application/project-catalog';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import {
	click,
	fakeCatalog,
	listed,
	openedProject,
	targetOf,
	type FakeCatalog,
} from '../../test-support';
import { texts } from '../../texts';
import { Projects } from './projects';

function show(value: ProjectsValue, state: unknown = null): void {
	const router: ReturnType<typeof createMemoryRouter> = createMemoryRouter(
		[{ path: '/', element: <Projects /> }],
		{ initialEntries: [{ pathname: '/', state }] },
	);
	render(
		<ProjectsContext value={value}>
			<RouterProvider router={router} />
		</ProjectsContext>,
	);
}

function catalogWith(...entries: ListedProject[]): FakeCatalog {
	const catalog: FakeCatalog = fakeCatalog();
	catalog.list.mockResolvedValue(entries);
	return catalog;
}

const addButton = (): HTMLElement => screen.getByRole('button', { name: texts.projects.add });

describe('Projects screen states', () => {
	it('should display the title, the building and the add action', async () => {
		document.title = 'Agent Vision';
		show({ catalog: fakeCatalog() });

		expect(
			await screen.findByRole('heading', { level: 1, name: texts.projects.title }),
		).toBeVisible();
		expect(screen.getByRole('img', { name: texts.projects.building })).toBeVisible();
		expect(addButton()).toBeEnabled();
		expect(document.title).toBe('Agent Vision');
	});

	it('should show the root folder sentence right after the subtitle', () => {
		show({ catalog: fakeCatalog() });

		expect(screen.getByText(texts.projects.subtitle).nextElementSibling).toHaveTextContent(
			texts.projects.addHint,
		);
	});

	it('should display a loading message while the projects are read', () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.list.mockReturnValue(new Promise<ListedProject[]>(() => undefined));

		show({ catalog });

		expect(screen.getByText(texts.projects.loading)).toBeVisible();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
		expect(screen.queryByText(texts.projects.empty)).not.toBeInTheDocument();
	});

	it('should display an empty message when there is no project', async () => {
		show({ catalog: fakeCatalog() });

		expect(await screen.findByText(texts.projects.empty)).toBeVisible();
		expect(screen.queryByRole('list', { name: texts.projects.list })).not.toBeInTheDocument();
	});

	it('should display an error when the projects cannot be read', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.list.mockRejectedValue(new Error('detalhe'));

		show({ catalog });

		expect(await screen.findByRole('alert')).toHaveTextContent(texts.projects.loadError);
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		expect(addButton()).toBeEnabled();
	});

	it('should display one floor per project with the newest on top', async () => {
		show({
			catalog: catalogWith(listed('a', 'blog'), listed('b', 'api'), listed('c', 'loja')),
		});

		const list: HTMLElement = await screen.findByRole('list', { name: texts.projects.list });

		expect(
			within(list)
				.getAllByRole('article')
				.map((card: HTMLElement) => card.textContent),
		).toEqual([
			expect.stringContaining('3ºloja'),
			expect.stringContaining('2ºapi'),
			expect.stringContaining('1ºblog'),
		]);
	});

	it('should display an old project with its name and that it needs to be configured again', async () => {
		const catalog: FakeCatalog = catalogWith(listed('a', 'antigo'));
		catalog.open.mockResolvedValue({
			status: 'setup_required',
			reason: 'old_access',
			name: 'antigo',
			target: targetOf('a', 'antigo'),
		});

		show({ catalog });

		const card: HTMLElement = await screen.findByRole('article', { name: 'antigo' });
		expect(await within(card).findByText(texts.projects.statuses.setupAgain)).toBeVisible();
		expect(
			within(card).getByRole('link', { name: texts.projects.settingsOf('antigo') }),
		).toBeVisible();
	});

	it('should display a hostile project name as text', async () => {
		const name: string = '<img src=x onerror=alert(1)>';

		show({ catalog: catalogWith(listed('a', name)) });

		expect(await screen.findByRole('heading', { level: 2, name })).toHaveTextContent(name);
		expect(screen.getAllByRole('img')).toHaveLength(1);
	});

	it('should display only the demo project when there is no catalog', () => {
		show({ demo: openedProject({}, { id: 'demo', name: 'projeto-demo' }) });

		const card: HTMLElement = screen.getByRole('article', { name: 'projeto-demo' });
		expect(card).toHaveTextContent(texts.demo.label);
		expect(screen.getByText(texts.demo.notice)).toBeVisible();
		expect(screen.queryByRole('button', { name: texts.projects.add })).not.toBeInTheDocument();
	});

	it('should announce the notice received from the previous screen', async () => {
		show({ catalog: fakeCatalog() }, { notice: texts.projects.removed });

		expect(await screen.findByText(texts.projects.removed)).toHaveAttribute('role', 'status');
	});

	it('should explain the refusal and offer another folder when the root is refused', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.pickRoot.mockResolvedValue({ status: 'claude_folder' });
		show({ catalog });

		await click(addButton());

		expect(screen.getByRole('alert')).toHaveTextContent(texts.setup.claudeFolder);
		await click(screen.getByRole('button', { name: texts.setup.chooseOther }));
		expect(catalog.pickRoot).toHaveBeenCalledTimes(2);
	});
});

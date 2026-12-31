import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { OpenedProject } from '../../../application/project-catalog';
import { useUiStore } from '../../state/ui-store';
import { App } from './app';

function open(hash: string, supported: boolean = true): ReturnType<typeof render> {
	window.location.hash = hash;
	return render(<App supported={supported} />);
}

beforeEach(() => {
	useUiStore.setState({ theme: 'light' });
});

afterEach(() => {
	window.location.hash = '';
	vi.unstubAllGlobals();
});

describe('App unsupported browser', () => {
	it('should use the light theme and offer no theme toggle', () => {
		open('#/', false);

		expect(document.documentElement.dataset.theme).toBe('light');
		expect(screen.queryByRole('button', { name: /tema/ })).not.toBeInTheDocument();
	});

	it('should explain that it works in desktop Chrome or Edge on Windows or Linux', () => {
		open('#/', false);

		expect(
			screen.getByRole('heading', { level: 1, name: /só abre no Chrome ou no Edge/ }),
		).toBeVisible();
		expect(screen.getByRole('main')).toHaveTextContent(/computador/);
		expect(screen.getByRole('main')).toHaveTextContent(/Windows ou Linux/);
		expect(screen.getByText('Navegador sem suporte')).toBeVisible();
	});

	it('should show no navigation nor useless buttons when on any route', () => {
		vi.stubGlobal('navigator', {});
		open('#/p/abc/time', false);

		expect(screen.getByRole('heading', { level: 1, name: /Chrome/ })).toBeVisible();
		expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('should copy the address when the browser allows it', async () => {
		const writeText: Mock<(...args: unknown[]) => unknown> = vi
			.fn()
			.mockResolvedValue(undefined);
		vi.stubGlobal('navigator', { clipboard: { writeText } });
		open('#/', false);

		fireEvent.click(screen.getByRole('button', { name: 'Copiar endereço' }));

		expect(writeText).toHaveBeenCalledWith(window.location.href);
		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('Endereço copiado'),
		);
	});

	it('should warn when copying fails', async () => {
		vi.stubGlobal('navigator', {
			clipboard: { writeText: vi.fn().mockRejectedValue(new Error('negado')) },
		});
		open('#/', false);

		fireEvent.click(screen.getByRole('button', { name: 'Copiar endereço' }));

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent(/barra de endereços/),
		);
	});
});

describe('App hash routes', () => {
	it('should name the tab Agent Vision in the page that loads the app', async () => {
		const { readFile } = await import('node:fs/promises');

		const page: string = await readFile('index.html', 'utf8');

		expect(page).toContain('<title>Agent Vision</title>');
	});

	it.each([
		['#/', 'Escolha um escritório'],
		['#/p/abc/ao-vivo', 'Ao vivo'],
		['#/p/abc/resumo', 'Resumo do time'],
		['#/p/abc/monitoramento', 'Configuração'],
		['#/nao-existe', 'Página não encontrada'],
	])('should open on route %s the screen %s', (hash: string, title: string) => {
		document.title = 'Agent Vision';
		open(hash);

		expect(screen.getByRole('heading', { level: 1, name: title })).toBeVisible();
		expect(document.title).toBe('Agent Vision');
	});

	it('should not show project tabs when on the projects screen', () => {
		open('#/');

		expect(screen.queryByRole('navigation', { name: 'Seções' })).not.toBeInTheDocument();
	});

	it('should mark the current section and move focus when navigating between project sections', async () => {
		open('#/p/abc/ao-vivo');
		const nav: HTMLElement = screen.getByRole('navigation', { name: 'Seções' });
		const link = (name: string): HTMLElement => within(nav).getByRole('link', { name });
		expect(link('Ao vivo')).toHaveAttribute('aria-current', 'page');
		expect(link('Resumo')).toHaveAttribute('href', '#/p/abc/resumo');

		fireEvent.click(link('Resumo'), { button: 0 });

		expect(
			await screen.findByRole('heading', { level: 1, name: 'Resumo do time' }),
		).toBeVisible();
		expect(window.location.hash).toBe('#/p/abc/resumo');
		expect(link('Resumo')).toHaveAttribute('aria-current', 'page');
		expect(link('Ao vivo')).not.toHaveAttribute('aria-current');
		expect(screen.getByRole('main')).toHaveFocus();
	});

	it('should focus the content without changing the route when the skip link is used', () => {
		open('#/p/abc/resumo');

		fireEvent.click(screen.getByRole('button', { name: 'Pular para o conteúdo' }));

		expect(screen.getByRole('main')).toHaveFocus();
		expect(window.location.hash).toBe('#/p/abc/resumo');
	});

	it.each([
		['#/p/abc/ao-vivo', 'Ao vivo'],
		['#/p/abc/resumo', 'Resumo'],
	])(
		'should offer two sections and mark only the open one when on route %s',
		(hash: string, current: string) => {
			open(hash);

			const links: HTMLElement[] = within(
				screen.getByRole('navigation', { name: 'Seções' }),
			).getAllByRole('link');

			expect(links.map((link: HTMLElement): string | null => link.textContent)).toEqual([
				'Ao vivo',
				'Resumo',
			]);
			expect(
				links
					.filter((link: HTMLElement): boolean => link.hasAttribute('aria-current'))
					.map((link: HTMLElement): (string | null)[] => [
						link.textContent,
						link.getAttribute('aria-current'),
					]),
			).toEqual([[current, 'page']]);
		},
	);

	it('should mark no section when on the monitoring screen', () => {
		open('#/p/abc/monitoramento');

		const links: HTMLElement[] = within(
			screen.getByRole('navigation', { name: 'Seções' }),
		).getAllByRole('link');

		expect(screen.getByRole('heading', { level: 1, name: 'Configuração' })).toBeVisible();
		expect(links.map((link: HTMLElement): string | null => link.textContent)).toEqual([
			'Ao vivo',
			'Resumo',
		]);
		links.forEach((link: HTMLElement): void => {
			expect(link).not.toHaveAttribute('aria-current');
		});
	});

	it.each(['#/p/abc/historico', '#/p/abc/sessao/s1'])(
		'should show page not found without sections when on the removed route %s',
		(hash: string) => {
			document.title = 'Agent Vision';
			open(hash);

			expect(
				screen.getByRole('heading', { level: 1, name: 'Página não encontrada' }),
			).toBeVisible();
			expect(document.title).toBe('Agent Vision');
			expect(screen.getByRole('link', { name: 'Voltar para Projetos' })).toHaveAttribute(
				'href',
				'#/',
			);
			expect(screen.queryByRole('navigation', { name: 'Seções' })).not.toBeInTheDocument();
		},
	);
});

describe('App theme toggle', () => {
	it('should default to the light theme', () => {
		expect(useUiStore.getInitialState().theme).toBe('light');
	});

	it('should switch to dark and back to light when the toggle is clicked', () => {
		open('#/');
		expect(document.documentElement.dataset.theme).toBe('light');

		fireEvent.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
		expect(document.documentElement.dataset.theme).toBe('dark');

		fireEvent.click(screen.getByRole('button', { name: 'Usar tema claro' }));
		expect(document.documentElement.dataset.theme).toBe('light');
	});
});

describe('App demo mode on the projects screen', () => {
	const demo: OpenedProject = {
		id: 'demo',
		name: 'projeto-demo',
		monitoring: { status: 'configured', collectorAlert: null },
		target: { id: 'demo', name: 'projeto-demo', folder: null },
	};

	it('should display the project read, labelled as demo', () => {
		window.location.hash = '#/';
		render(<App supported demo={demo} />);

		const card: HTMLElement = screen.getByRole('article', { name: 'projeto-demo' });
		expect(card).toHaveTextContent('Demonstração');
		expect(screen.queryByText('Esta tela ainda não tem conteúdo.')).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Adicionar projeto' })).not.toBeInTheDocument();
	});

	it('should display no project when demo mode is off', () => {
		open('#/');

		expect(screen.queryByRole('article')).not.toBeInTheDocument();
		expect(screen.queryByText('Demonstração')).not.toBeInTheDocument();
	});

	it('should still show the unsupported browser screen when a demo project is given', () => {
		window.location.hash = '#/';
		render(<App supported={false} demo={demo} />);

		expect(screen.getByRole('heading', { level: 1, name: /Chrome/ })).toBeVisible();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
	});
});

describe('App project root', () => {
	it('should redirect to the live section when the project route has no section', async () => {
		open('#/p/abc');

		expect(await screen.findByRole('heading', { level: 1, name: 'Ao vivo' })).toBeVisible();
		expect(window.location.hash).toBe('#/p/abc/ao-vivo');
	});
});

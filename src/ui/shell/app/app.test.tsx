import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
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

describe('US-04: navegador sem suporte', () => {
	it('abre no tema claro e não oferece alternância de tema', () => {
		open('#/', false);

		expect(document.documentElement.dataset.theme).toBe('light');
		expect(screen.queryByRole('button', { name: /tema/ })).not.toBeInTheDocument();
	});

	it('explica que funciona em Chrome ou Edge no computador, em Windows e Linux', () => {
		open('#/', false);

		expect(
			screen.getByRole('heading', { level: 1, name: /só abre no Chrome ou no Edge/ }),
		).toBeVisible();
		expect(screen.getByRole('main')).toHaveTextContent(/computador/);
		expect(screen.getByRole('main')).toHaveTextContent(/Windows ou Linux/);
		expect(screen.getByText('Navegador sem suporte')).toBeVisible();
	});

	it('vale para qualquer rota e não mostra navegação nem botão sem função', () => {
		vi.stubGlobal('navigator', {});
		open('#/p/abc/time', false);

		expect(screen.getByRole('heading', { level: 1, name: /Chrome/ })).toBeVisible();
		expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('copia o endereço quando o navegador permite', async () => {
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

	it('avisa quando a cópia falha', async () => {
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

describe('US-04: rotas em hash (arquitetura §4.5)', () => {
	it.each([
		['#/', 'Projetos'],
		['#/p/abc/time', 'Time'],
		['#/p/abc/ao-vivo', 'Ao vivo'],
		['#/p/abc/historico', 'Histórico'],
		['#/p/abc/sessao/s1', 'Sessão'],
		['#/p/abc/resumo', 'Resumo do time'],
		['#/p/abc/monitoramento', 'Monitoramento'],
		['#/nao-existe', 'Página não encontrada'],
	])('%s abre a tela %s', (hash: string, title: string) => {
		open(hash);

		expect(screen.getByRole('heading', { level: 1, name: title })).toBeVisible();
		expect(document.title).toBe(`${title} · agent-vision`);
	});

	it('na tela de projetos não há abas de projeto', () => {
		open('#/');

		expect(screen.queryByRole('navigation', { name: 'Seções' })).not.toBeInTheDocument();
	});

	it('navega entre as seções do projeto, marcando a atual e movendo o foco', async () => {
		open('#/p/abc/ao-vivo');
		const nav: HTMLElement = screen.getByRole('navigation', { name: 'Seções' });
		const link = (name: string): HTMLElement => within(nav).getByRole('link', { name });
		expect(link('Ao vivo')).toHaveAttribute('aria-current', 'page');
		expect(link('Time')).toHaveAttribute('href', '#/p/abc/time');

		fireEvent.click(link('Time'), { button: 0 });

		expect(await screen.findByRole('heading', { level: 1, name: 'Time' })).toBeVisible();
		expect(window.location.hash).toBe('#/p/abc/time');
		expect(link('Time')).toHaveAttribute('aria-current', 'page');
		expect(link('Ao vivo')).not.toHaveAttribute('aria-current');
		expect(screen.getByRole('main')).toHaveFocus();
	});

	it('o detalhe da sessão mantém Histórico marcado', () => {
		open('#/p/abc/sessao/s1');

		expect(screen.getByRole('link', { name: 'Histórico' })).toHaveAttribute(
			'aria-current',
			'page',
		);
	});

	it('o link de pular leva o foco ao conteúdo sem mudar a rota', () => {
		open('#/p/abc/time');

		fireEvent.click(screen.getByRole('button', { name: 'Pular para o conteúdo' }));

		expect(screen.getByRole('main')).toHaveFocus();
		expect(window.location.hash).toBe('#/p/abc/time');
	});
});

describe('US-04: alternância de tema', () => {
	it('o tema padrão é o claro', () => {
		expect(useUiStore.getInitialState().theme).toBe('light');
	});

	it('começa no claro e alterna para o escuro e de volta', () => {
		open('#/');
		expect(document.documentElement.dataset.theme).toBe('light');

		fireEvent.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
		expect(document.documentElement.dataset.theme).toBe('dark');

		fireEvent.click(screen.getByRole('button', { name: 'Usar tema claro' }));
		expect(document.documentElement.dataset.theme).toBe('light');
	});
});

describe('US-04: modo demonstração na tela Projetos', () => {
	const project: { name: string; agentCount: number } = { name: 'projeto-demo', agentCount: 3 };

	it('mostra o projeto lido, rotulado como demonstração', () => {
		window.location.hash = '#/';
		render(<App supported demoProject={project} />);

		const card: HTMLElement = screen.getByRole('article', { name: 'projeto-demo' });
		expect(card).toHaveTextContent('Demonstração');
		expect(card).toHaveTextContent('3 agentes encontrados');
		expect(screen.queryByText('Esta tela ainda não tem conteúdo.')).not.toBeInTheDocument();
	});

	it('usa o singular para um agente', () => {
		window.location.hash = '#/';
		render(<App supported demoProject={{ ...project, agentCount: 1 }} />);

		expect(screen.getByRole('article')).toHaveTextContent('1 agente encontrado');
	});

	it('sem demonstração não há projeto', () => {
		open('#/');

		expect(screen.queryByRole('article')).not.toBeInTheDocument();
		expect(screen.queryByText('Demonstração')).not.toBeInTheDocument();
	});

	it('não contorna a tela de navegador sem suporte', () => {
		window.location.hash = '#/';
		render(<App supported={false} demoProject={project} />);

		expect(screen.getByRole('heading', { level: 1, name: /Chrome/ })).toBeVisible();
		expect(screen.queryByRole('article')).not.toBeInTheDocument();
	});
});

describe('US-04: raiz do projeto', () => {
	it('#/p/:id sem seção abre Ao vivo', async () => {
		open('#/p/abc');

		expect(await screen.findByRole('heading', { level: 1, name: 'Ao vivo' })).toBeVisible();
		expect(window.location.hash).toBe('#/p/abc/ao-vivo');
	});
});

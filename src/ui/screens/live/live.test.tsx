import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { LiveFeed, LiveUpdate } from '../../../application/live-feed';
import type { OpenedProject } from '../../../application/project-catalog';
import type { AgentCall, Session } from '../../../domain/session';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import { Live } from './live';

const NOW: Date = new Date(2026, 0, 2, 15, 0, 0);

interface FakeFeed extends LiveFeed {
	emit(update: LiveUpdate): void;
	subscribe: Mock<LiveFeed['subscribe']>;
	stopped: Mock<() => void>;
}

type Router = ReturnType<typeof createMemoryRouter>;

function ago(seconds: number): string {
	return new Date(NOW.getTime() - seconds * 1000).toISOString();
}

function call(id: string, start: number, overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id,
		agentType: 'alpha',
		callerId: null,
		requestId: 'r1',
		startedAt: ago(start),
		status: 'running',
		...overrides,
	};
}

function session(id: string, calls: AgentCall[], overrides: Partial<Session> = {}): Session {
	return {
		id,
		startedAt: ago(600),
		lastEventAt: ago(1),
		status: 'active',
		requests: [{ id: 'r1', time: ago(600), auto: false }],
		calls,
		tokensTotal: { input: 12_300, output: 0, cacheRead: 0, cacheWrite: 0 },
		...overrides,
	};
}

function ready(...sessions: Session[]): LiveUpdate {
	return { status: 'ready', snapshot: { team: ['alpha', 'beta'], sessions } };
}

function fakeFeed(): FakeFeed {
	let listener: (update: LiveUpdate) => void = (): void => undefined;
	const stopped: Mock<() => void> = vi.fn<() => void>();
	return {
		stopped,
		subscribe: vi.fn<LiveFeed['subscribe']>(
			(next: (update: LiveUpdate) => void): (() => void) => {
				listener = next;
				return stopped;
			},
		),
		emit(update: LiveUpdate): void {
			act(() => listener(update));
		},
	};
}

function show(
	live: LiveFeed | undefined,
	search: string = '',
	projects: ProjectsValue = {},
): Router {
	const project: OpenedProject = {
		id: 'p1',
		name: 'loja',
		agentCount: 2,
		installer: {} as OpenedProject['installer'],
		live,
	};
	const router: Router = createMemoryRouter(
		[
			{
				path: '/p/:id',
				element: <Outlet context={project} />,
				children: [{ path: 'ao-vivo', element: <Live /> }],
			},
		],
		{ initialEntries: [`/p/p1/ao-vivo${search}`] },
	);
	render(
		<ProjectsContext value={projects}>
			<RouterProvider router={router} />
		</ProjectsContext>,
	);
	return router;
}

const param = (router: Router, name: string): string | null =>
	new URLSearchParams(router.state.location.search).get(name);

const counters = (): (string | null)[] =>
	within(screen.getByRole('region', { name: 'Resumo ao vivo' }))
		.getAllByRole('listitem')
		.map((item: HTMLElement): string | null => item.textContent);

const sequence = (): HTMLElement => screen.getByRole('region', { name: 'Sequência de chamadas' });
const tree = (): HTMLElement => screen.getByRole('region', { name: 'Árvore de chamadas' });
const inSequence = (name: RegExp): HTMLElement => within(sequence()).getByRole('button', { name });
const inTree = (name: RegExp): HTMLElement => within(tree()).getByRole('treeitem', { name });
const team = (): HTMLElement => screen.getByRole('region', { name: 'Time' });
const inTeam = (name: RegExp): HTMLElement => within(team()).getByRole('button', { name });
const feedRegion = (): HTMLElement => screen.getByRole('region', { name: 'Feed de atividade' });
const inFeed = (name: RegExp): HTMLElement => within(feedRegion()).getByRole('button', { name });
const details = (): HTMLElement => screen.getByRole('dialog', { name: 'Detalhes de alpha' });
const openTab = (name: 'Árvore' | 'Sequência'): void => {
	fireEvent.click(screen.getByRole('tab', { name }));
};
const select = (): HTMLSelectElement => screen.getByRole('combobox', { name: 'Sessão' });

const announced = (): (string | null)[] =>
	within(screen.getByRole('log'))
		.queryAllByRole('paragraph')
		.map((item: HTMLElement): string | null => item.textContent);

describe('Live', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should say live reading is not available when the project has no feed', () => {
		show(undefined);

		expect(
			screen.getByRole('heading', { level: 2, name: 'Leitura ainda não disponível' }),
		).toBeVisible();
		expect(screen.getByRole('link', { name: 'Configurar monitoramento' })).toHaveAttribute(
			'href',
			'/p/p1/monitoramento',
		);
		expect(screen.queryByText(/Luzes apagadas/)).not.toBeInTheDocument();
	});

	it('should announce the loading state until the first reading arrives', () => {
		show(fakeFeed());

		expect(screen.getByRole('status')).toHaveTextContent('Carregando as sessões…');
		expect(screen.getByRole('heading', { level: 1, name: 'Ao vivo' })).toBeInTheDocument();
		expect(document.title).toBe('Ao vivo · agent-vision');
	});

	it('should show the lights off state with a link to the history when no session is active', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready(session('s1', [], { status: 'ended' })));

		expect(screen.getByRole('heading', { level: 2, name: 'Luzes apagadas' })).toBeVisible();
		expect(screen.getByRole('link', { name: 'Ver histórico' })).toHaveAttribute(
			'href',
			'/p/p1/historico',
		);
		expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
	});

	it('should show an alert and read again when the retry button is used', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit({ status: 'error' });

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Os eventos do projeto sumiram ou estão bloqueados.',
		);
		fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
		expect(feed.stopped).toHaveBeenCalledOnce();
		expect(feed.subscribe).toHaveBeenCalledTimes(2);
		feed.emit(ready(session('s1', [call('a', 10)])));
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		openTab('Sequência');
		expect(inSequence(/alpha/)).toBeVisible();
	});

	it('should stop reading when the screen is left', () => {
		const feed: FakeFeed = fakeFeed();
		const router: Router = show(feed);

		act(() => void router.navigate('/p/p1/outra'));

		expect(feed.stopped).toHaveBeenCalledOnce();
	});

	it('should summarize project, session, active agents, calls and tokens', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(
			ready(
				session('s1', [
					call('a', 30),
					call('b', 20, { agentType: 'beta' }),
					call('c', 10),
					call('d', 40, { status: 'done', endedAt: ago(35) }),
				]),
			),
		);

		expect(screen.getByRole('region', { name: 'Resumo ao vivo' })).toHaveTextContent('loja');
		expect(counters()).toEqual(['2 ativos', '4 chamadas', '12,3 mil tokens']);
		expect(select()).toHaveTextContent(/hoje .* · ao vivo/);
	});

	it('should use the singular and count agents with a lost call apart', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready(session('s1', [call('a', 30, { status: 'no_signal' }), call('b', 20)])));

		expect(counters()).toEqual(['1 ativo', '2 chamadas', '12,3 mil tokens', '1 sem sinal']);
	});

	it('should keep the running time ticking while a call is active', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 10)])));
		expect(inTree(/alpha/)).toHaveTextContent('Ativo 00:10');

		act(() => void vi.advanceTimersByTime(5000));

		expect(inTree(/alpha/)).toHaveTextContent('Ativo 00:15');
		openTab('Sequência');
		expect(inSequence(/alpha/)).toHaveTextContent('Ativo 00:15');
	});

	it('should update tree, sequence and total when a call finishes', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 90)])));

		feed.emit(
			ready(
				session(
					's1',
					[
						call('a', 90, {
							status: 'done',
							endedAt: ago(0),
							tokens: { input: 2000, output: 0, cacheRead: 0, cacheWrite: 0 },
						}),
					],
					{ tokensTotal: { input: 14_300, output: 0, cacheRead: 0, cacheWrite: 0 } },
				),
			),
		);

		expect(inTree(/alpha/)).toHaveTextContent('Concluído 1m30s');
		expect(inTree(/alpha/)).toHaveTextContent('2,0 mil tokens');
		openTab('Sequência');
		expect(inSequence(/alpha/)).toHaveTextContent('Concluído 1m30s');
		expect(inSequence(/alpha/)).toHaveTextContent('2,0 mil tokens');
		expect(counters()).toContain('14,3 mil tokens');
		expect(counters()[0]).toBe('0 ativos');
	});

	it('should return a lost call to done when its end arrives late', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 1000, { status: 'no_signal' })])));
		expect(inTree(/alpha/)).toHaveTextContent('Sem sinal');

		feed.emit(ready(session('s1', [call('a', 1000, { status: 'done', endedAt: ago(0) })])));

		expect(inTree(/alpha/)).toHaveTextContent('Concluído');
		openTab('Sequência');
		expect(inSequence(/alpha/)).not.toHaveTextContent('Sem sinal');
		expect(counters()).not.toContain('1 sem sinal');
	});

	it('should switch between sessions in progress and keep the choice in the address', () => {
		const feed: FakeFeed = fakeFeed();
		const router: Router = show(feed);
		const first: Session = session('s1', [call('a', 30)]);
		const second: Session = session('s2', [call('b', 20, { agentType: 'beta' })], {
			lastEventAt: ago(60),
		});
		feed.emit(ready(first, second));
		expect(select().value).toBe('s1');
		expect(within(select()).getAllByRole('option')).toHaveLength(2);

		fireEvent.change(select(), { target: { value: 's2' } });

		expect(param(router, 'sessao')).toBe('s2');
		openTab('Sequência');
		expect(inSequence(/beta/)).toBeVisible();
		expect(within(sequence()).queryByRole('button', { name: /alpha/ })).not.toBeInTheDocument();
	});

	it('should open the session named in the address and fall back when it does not exist', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '?sessao=s2');

		feed.emit(ready(session('s1', []), session('s2', [], { lastEventAt: ago(60) })));
		expect(select().value).toBe('s2');

		feed.emit(ready(session('s1', [])));
		expect(select().value).toBe('s1');
	});

	it('should keep the first shown session when another one becomes more recent', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', []), session('s2', [], { lastEventAt: ago(60) })));

		feed.emit(ready(session('s1', [], { lastEventAt: ago(90) }), session('s2', [])));

		expect(select().value).toBe('s1');
	});

	it('should drop the selected call when the session changes', () => {
		const feed: FakeFeed = fakeFeed();
		const router: Router = show(feed, '?chamada=a');
		feed.emit(
			ready(session('s1', [call('a', 30)]), session('s2', [], { lastEventAt: ago(60) })),
		);

		fireEvent.change(select(), { target: { value: 's2' } });

		expect(param(router, 'chamada')).toBeNull();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('should open the details from the address with the focus inside the dialog', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '?chamada=a');

		feed.emit(ready(session('s1', [call('a', 30)])));

		expect(details()).toBeVisible();
		expect(within(details()).getByRole('button', { name: 'Fechar' })).toHaveFocus();
		expect(inTree(/alpha/)).toHaveAttribute('aria-selected', 'true');
		expect(inTeam(/alpha/)).toHaveAttribute('aria-current', 'true');
		expect(inFeed(/alpha/)).toHaveAttribute('aria-current', 'true');
		openTab('Sequência');
		expect(inSequence(/alpha/)).toHaveAttribute('aria-current', 'true');
	});

	it('should show no details when the address names a missing call', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '?chamada=nada');

		feed.emit(ready(session('s1', [call('a', 30)])));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it.each([
		['tree', 'Árvore', inTree],
		['sequence', 'Sequência', inSequence],
		['team list', 'Árvore', inTeam],
		['activity feed', 'Árvore', inFeed],
	] as const)(
		'should focus the details and return the focus to the %s when Escape is pressed',
		(_: string, tab: 'Árvore' | 'Sequência', find: (name: RegExp) => HTMLElement) => {
			const feed: FakeFeed = fakeFeed();
			const router: Router = show(feed);
			feed.emit(ready(session('s1', [call('a', 30)])));
			openTab(tab);
			const opener: HTMLElement = find(/alpha/);
			opener.focus();

			fireEvent.click(opener);

			expect(within(details()).getByRole('button', { name: 'Fechar' })).toHaveFocus();
			expect(param(router, 'chamada')).toBe('a');

			fireEvent.keyDown(details(), { key: 'Escape' });

			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

			expect(param(router, 'chamada')).toBeNull();
			expect(find(/alpha/)).toHaveFocus();
		},
	);

	it('should close the details when the selected call is chosen again', () => {
		const feed: FakeFeed = fakeFeed();
		const router: Router = show(feed);
		feed.emit(ready(session('s1', [call('a', 30)])));

		fireEvent.click(inTree(/alpha/));
		fireEvent.click(inTree(/alpha/));

		expect(param(router, 'chamada')).toBeNull();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('should return the focus to a call button when details opened by address are closed', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '?chamada=a');
		feed.emit(ready(session('s1', [call('a', 30)])));

		fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(inTree(/alpha/)).toHaveFocus();
	});

	it('should return the focus to the same call when the tree is rebuilt before closing', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 30, { callerId: undefined })])));
		const opener: HTMLElement = inTree(/alpha/);
		opener.focus();
		fireEvent.click(opener);
		feed.emit(ready(session('s1', [call('a', 30)])));

		fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(inTree(/alpha/)).toHaveFocus();
	});

	it('should filter the team and keep the filter in the address when a counter is clicked', () => {
		const feed: FakeFeed = fakeFeed();
		const router: Router = show(feed);
		feed.emit(
			ready(
				session('s1', [
					call('a', 30),
					call('b', 20, { agentType: 'beta', status: 'no_signal' }),
				]),
			),
		);

		fireEvent.click(screen.getByRole('button', { name: '1 sem sinal' }));

		expect(param(router, 'filtro')).toBe('sem-sinal');
		expect(inTeam(/beta/)).toBeVisible();
		expect(within(team()).queryByRole('button', { name: /alpha/ })).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: '1 ativo' }));

		expect(param(router, 'filtro')).toBe('ativos');
		expect(inTeam(/alpha/)).toBeVisible();
		expect(within(team()).queryByRole('button', { name: /beta/ })).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: '1 ativo' }));

		expect(param(router, 'filtro')).toBeNull();
		expect(within(team()).getAllByRole('button')).toHaveLength(2);
	});

	it.each([
		['ativos', '1 ativo'],
		['sem-sinal', '1 sem sinal'],
	])('should apply the %s filter when the address names it', (value: string, name: string) => {
		const feed: FakeFeed = fakeFeed();
		show(feed, `?filtro=${value}`);

		feed.emit(
			ready(
				session('s1', [
					call('a', 30),
					call('b', 20, { agentType: 'beta', status: 'no_signal' }),
				]),
			),
		);

		expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
		expect(within(team()).getAllByRole('button')).toHaveLength(1);
	});

	it('should ignore a filter the address cannot name', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '?filtro=outro');

		feed.emit(ready(session('s1', [call('a', 30), call('b', 20, { agentType: 'beta' })])));

		expect(within(team()).getAllByRole('button')).toHaveLength(2);
	});

	it('should open the screen of the other project only after Enter when browsing by keyboard', () => {
		const feed: FakeFeed = fakeFeed();
		const demo: OpenedProject = {
			id: 'p2',
			name: 'blog',
			agentCount: 0,
			installer: {} as OpenedProject['installer'],
			live: undefined,
		};
		const router: Router = show(feed, '', { demo });
		feed.emit(ready(session('s1', [])));
		const project: HTMLElement = screen.getByRole('combobox', { name: 'Projeto' });

		fireEvent.keyDown(project, { key: 'ArrowDown' });
		fireEvent.change(project, { target: { value: 'p2' } });

		expect(router.state.location.pathname).toBe('/p/p1/ao-vivo');

		fireEvent.keyDown(project, { key: 'Enter' });

		expect(router.state.location.pathname).toBe('/p/p2/ao-vivo');
	});

	it('should show the finish toast only for a call that ends while the screen is open', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const old: AgentCall = call('z', 300, { status: 'done', endedAt: ago(200) });
		feed.emit(ready(session('s1', [old, call('a', 90)])));
		expect(screen.queryByText('ding!')).not.toBeInTheDocument();

		feed.emit(ready(session('s1', [old, call('a', 90, { status: 'done', endedAt: ago(0) })])));

		expect(screen.getByText('ding!')).toBeVisible();
	});

	it('should show no toast when the session is switched to one with finished calls', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(
			ready(
				session('s1', [call('a', 90)]),
				session('s2', [call('b', 90, { status: 'done', endedAt: ago(5) })], {
					lastEventAt: ago(60),
				}),
			),
		);

		fireEvent.change(select(), { target: { value: 's2' } });

		expect(screen.queryByText('ding!')).not.toBeInTheDocument();
	});

	it('should announce a finish in a single polite region when the toast also appears', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 90)])));

		feed.emit(ready(session('s1', [call('a', 90, { status: 'done', endedAt: ago(0) })])));

		expect(announced()).toEqual(['alpha concluiu']);
		expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
		expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'off');
	});

	it('should announce nothing on the first reading', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready(session('s1', [call('a', 30)])));

		expect(announced()).toEqual([]);
	});

	it('should log each start, end and signal loss, including repeated messages', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const done: AgentCall = call('a', 30, { status: 'done', endedAt: ago(1) });
		feed.emit(ready(session('s1', [])));

		feed.emit(ready(session('s1', [call('a', 30)])));
		feed.emit(ready(session('s1', [done])));
		feed.emit(ready(session('s1', [done, call('b', 5)])));
		feed.emit(ready(session('s1', [done, call('b', 5)])));
		feed.emit(ready(session('s1', [done, call('b', 5, { status: 'no_signal' })])));

		expect(announced()).toEqual([
			'alpha começou',
			'alpha concluiu',
			'alpha começou',
			'alpha está sem sinal',
		]);
	});

	it('should keep only the 20 latest announcements', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [])));

		feed.emit(
			ready(
				session(
					's1',
					Array.from({ length: 25 }, (_: unknown, index: number): AgentCall =>
						call(`c${index}`, 100 - index, { agentType: `agent-${index}` }),
					),
				),
			),
		);

		expect(announced()).toHaveLength(20);
		expect(announced()[0]).toBe('agent-5 começou');
		expect(announced()[19]).toBe('agent-24 começou');
	});
});

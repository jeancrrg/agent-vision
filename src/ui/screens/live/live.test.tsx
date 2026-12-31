import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { LiveFeed, LiveUpdate } from '../../../application/live-feed';
import type { Monitoring, OpenedProject } from '../../../application/project-catalog';
import type { AgentCall, Session } from '../../../domain/session';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import { App } from '../../shell/app/app';
import { fakeCatalog, listed, openedProject, type FakeCatalog } from '../../test-support';
import { texts } from '../../texts';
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
	return { status: 'ready', snapshot: { sessions, skippedFiles: 0 } };
}

function skipping(...sessions: Session[]): LiveUpdate {
	return { status: 'ready', snapshot: { sessions, skippedFiles: 2 } };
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
	monitoring: Partial<Monitoring> = {},
): Router {
	const project: OpenedProject = openedProject(monitoring, { live });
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
		expect(screen.getByRole('link', { name: 'Configuração' })).toHaveAttribute(
			'href',
			'/p/p1/monitoramento',
		);
		expect(screen.queryByText(/Luzes apagadas/)).not.toBeInTheDocument();
	});

	it('should announce the loading state until the first reading arrives', () => {
		document.title = 'Agent Vision';
		show(fakeFeed());

		expect(screen.getByText('Carregando as sessões…')).toHaveAttribute('role', 'status');
		expect(screen.getByRole('heading', { level: 1, name: 'Ao vivo' })).toBeInTheDocument();
		// The tab keeps the title of index.html on every screen.
		expect(document.title).toBe('Agent Vision');
	});

	it('should show the lights off state with a link to change the project when no session is active', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready());

		expect(screen.getByRole('heading', { level: 2, name: 'Luzes apagadas' })).toBeVisible();
		expect(screen.getByRole('link', { name: 'Trocar de projeto' })).toHaveAttribute(
			'href',
			'/',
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
		const demo: OpenedProject = openedProject({}, { id: 'p2', name: 'blog' });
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
		expect(screen.getByText('ding!').closest('[role="status"]')).toHaveAttribute(
			'aria-live',
			'off',
		);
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

	const office = (): HTMLElement => screen.getByRole('region', { name: texts.live.office });
	const darkOffice = (): HTMLElement =>
		screen.getByRole('heading', { name: texts.live.emptyTitle }).parentElement!;
	const idle: Session = session('s1', [call('a', 30)], { status: 'ended' });

	it.each<[string, Session[]]>([
		['there is no session', []],
		['only finished sessions exist', [idle]],
	])(
		'should say that the session shows up by itself when %s',
		(_case: string, sessions: Session[]) => {
			const feed: FakeFeed = fakeFeed();
			show(feed);

			feed.emit(ready(...sessions));

			expect(darkOffice()).toHaveTextContent(texts.live.empty);
			expect(office()).toBeInTheDocument();
		},
	);

	it.each<[string, Partial<Monitoring>, string]>([
		['is not configured', { status: 'not_configured' }, texts.live.emptyNotConfigured],
		[
			'lost the collector',
			{ status: 'missing_collector', collectorAlert: 'missing_collector' },
			texts.live.emptyMissingCollector,
		],
		[
			'lost the collector and the page is old',
			{ status: 'stale_app', collectorAlert: 'missing_collector' },
			'Nenhuma sessão em andamento. Recarregue a página primeiro: o coletor precisa ser restaurado.',
		],
	])(
		'should say what to do first when the project %s',
		(_case: string, monitoring: Partial<Monitoring>, text: string) => {
			for (const sessions of [[], [idle]]) {
				const feed: FakeFeed = fakeFeed();
				show(feed, '', {}, monitoring);

				feed.emit(ready(...sessions));

				expect(darkOffice()).toHaveTextContent(text);
				expect(screen.queryByText(texts.live.empty)).not.toBeInTheDocument();
				expect(screen.queryByText(texts.live.notShowingUp)).not.toBeInTheDocument();
				cleanup();
			}
		},
	);

	it('should keep the current text when the page is old and the collector exists', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '', {}, { status: 'stale_app' });

		feed.emit(ready());

		expect(darkOffice()).toHaveTextContent(texts.live.empty);
		expect(screen.getByText(texts.live.notShowingUp)).toBeVisible();
	});

	it('should keep the collector warning visible when reading fails', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed, '', {}, { status: 'missing_collector', collectorAlert: 'missing_collector' });

		feed.emit({ status: 'error' });

		expect(screen.getByText(texts.monitoring.missingText)).toBeVisible();
		expect(screen.getByRole('button', { name: texts.live.retry })).toBeVisible();
		expect(screen.getByRole('button', { name: texts.live.reopen })).toBeVisible();
	});

	it('should fill a live region that was already there when files are skipped', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const region: HTMLElement | undefined = screen
			.getAllByRole('status')
			.find((item: HTMLElement): boolean => item.textContent === '');
		expect(region).toBeDefined();

		for (const sessions of [[], [session('s1', [call('a', 10)])]]) {
			feed.emit(skipping(...sessions));

			expect(region).toBeInTheDocument();
			expect(region).toHaveTextContent(texts.live.skippedFiles);
			const announcing: HTMLElement[] = screen
				.getAllByText(texts.live.skippedFiles)
				.filter((item: HTMLElement): boolean =>
					Boolean(item.closest('[role="status"], [role="alert"], [aria-live]')),
				);
			expect(announcing).toEqual([region]);
		}

		feed.emit(ready());

		expect(region).toBeEmptyDOMElement();
		expect(screen.queryByText(texts.live.skippedFiles)).not.toBeInTheDocument();
	});

	it('should show the orchestrator of the session by name when no call was made', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready(session('s1', [], { orchestratorType: 'tech-lead-agent' })));

		expect(team()).toHaveTextContent('tech-lead-agent');
		expect(within(team()).queryByRole('button')).not.toBeInTheDocument();
		expect(screen.queryByText(texts.live.emptyTitle)).not.toBeInTheDocument();
	});

	it('should name the main character generically when the session defines none', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(ready(session('s1', [])));

		expect(team()).toHaveTextContent(texts.live.orchestrator);
		expect(screen.getByRole('combobox', { name: texts.live.team })).toHaveValue(
			texts.live.orchestrator,
		);
	});

	it('should keep one item per agent when it is called again', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const first: AgentCall = call('a', 90, { status: 'done', endedAt: ago(60) });
		feed.emit(ready(session('s1', [first])));
		expect(inTeam(/alpha/)).toHaveTextContent('Concluído');

		feed.emit(ready(session('s1', [first, call('b', 5, { description: 'Segunda vez' })])));

		expect(within(team()).getAllByRole('button', { name: /alpha/ })).toHaveLength(1);
		expect(inTeam(/alpha/)).toHaveTextContent('Ativo');
		expect(inTeam(/alpha/)).toHaveTextContent('Segunda vez');
		expect(within(tree()).getAllByRole('treeitem', { name: /^alpha/ })).toHaveLength(2);
		openTab('Sequência');
		expect(within(sequence()).getAllByRole('button', { name: /alpha/ })).toHaveLength(2);
	});

	it('should show parallel and nested agents, whatever their origin, the same way', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(
			ready(
				session('s1', [
					call('a', 30, { agentType: 'global-agent' }),
					call('b', 30, { agentType: 'project-agent' }),
					call('c', 20, { agentType: 'general-purpose', callerId: 'b' }),
				]),
			),
		);

		for (const name of [/global-agent/, /project-agent/, /general-purpose/]) {
			expect(inTeam(name)).toHaveTextContent('Ativo');
		}
		expect(within(team()).getAllByRole('button')).toHaveLength(3);
		expect(inTree(/^project-agent/)).toHaveAttribute('aria-level', '2');
		expect(inTree(/^general-purpose/)).toHaveAttribute('aria-level', '3');
		expect(team()).not.toHaveTextContent(/global |projeto|embutido/i);
	});

	it('should keep the ended session selectable and mark its open call as without signal', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [call('a', 30)])));

		feed.emit(
			ready(
				session('s1', [call('a', 30, { status: 'no_signal' })], {
					status: 'ended',
					endedAt: ago(0),
				}),
			),
		);

		expect(darkOffice()).toHaveTextContent(texts.live.empty);
		expect(select()).toHaveTextContent(/encerrada/);
		expect(inTree(/alpha/)).toHaveTextContent('Sem sinal');
		expect(counters()).toContain('12,3 mil tokens');
		openTab('Sequência');
		expect(inSequence(/alpha/)).toHaveTextContent('Sem sinal');
	});

	it('should move to the session in progress when the automatic one ends', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const second: Session = session('s2', [], { lastEventAt: ago(60) });
		feed.emit(ready(session('s1', []), second));
		expect(select().value).toBe('s1');

		feed.emit(ready(session('s1', [], { status: 'ended' }), second));

		expect(select().value).toBe('s2');
	});

	it('should list only the sessions of the chosen team', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const lead: Partial<Session> = { orchestratorType: 'tech-lead-agent' };
		feed.emit(
			ready(
				session('s1', [], lead),
				session('s2', [], { ...lead, lastEventAt: ago(60) }),
				session('s3', [], { lastEventAt: ago(90) }),
			),
		);
		const teams: HTMLElement = screen.getByRole('combobox', { name: texts.live.team });
		const options = (field: HTMLElement): number => within(field).getAllByRole('option').length;
		expect(options(teams)).toBe(2);
		expect(options(select())).toBe(2);

		fireEvent.change(teams, { target: { value: texts.live.orchestrator } });

		expect(select().value).toBe('s3');
		expect(options(select())).toBe(1);
	});

	it('should keep the user choice when a new session arrives', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const first: Session = session('s1', []);
		const second: Session = session('s2', [], { lastEventAt: ago(60) });
		feed.emit(ready(first, second));
		fireEvent.change(select(), { target: { value: 's2' } });

		feed.emit(ready(session('s3', []), first, second));

		expect(select().value).toBe('s2');
		expect(within(select()).getAllByRole('option')).toHaveLength(3);
	});

	it('should show the agent as done in the panels as soon as its call ends', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		feed.emit(ready(session('s1', [])));
		feed.emit(ready(session('s1', [call('a', 30)])));

		feed.emit(ready(session('s1', [call('a', 30, { status: 'done', endedAt: ago(1) })])));

		expect(inTeam(/alpha/)).toHaveTextContent('Concluído');
		expect(inTree(/alpha/)).toHaveTextContent('Concluído');
	});

	it('should carry no robot nor screen lines over when the team changes during a walk', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);
		const lead: Partial<Session> = { orchestratorType: 'tech-lead-agent' };
		const other: Session = session('s2', [call('b', 30, { agentType: 'beta' })], {
			lastEventAt: ago(60),
		});
		feed.emit(ready(session('s1', [], lead), other));
		feed.emit(ready(session('s1', [call('a', 30)], lead), other));
		const office = (): HTMLElement => screen.getByRole('region', { name: texts.live.office });
		const label = (name: string): HTMLElement | null => within(office()).queryByText(name);
		const lines = (): number => office().querySelectorAll('[style*="--art"]').length;
		const before: string | undefined = label('alpha')?.style.cssText;
		// Long enough for alpha to sit at the orchestrator desk.
		for (let frames: number = 0; frames < 200 && lines() === 0; frames += 1) {
			act((): void => void vi.advanceTimersByTime(50));
		}
		expect(label('alpha')?.style.cssText).not.toBe(before);
		expect(lines()).toBe(1);

		fireEvent.change(screen.getByRole('combobox', { name: texts.live.team }), {
			target: { value: texts.live.orchestrator },
		});

		expect(label('alpha')).not.toBeInTheDocument();
		expect(lines()).toBe(1);
		const placed: string | undefined = label('beta')?.style.cssText;
		act((): void => void vi.advanceTimersByTime(5000));
		expect(label('beta')?.style.cssText).toBe(placed);
		// Only the monitor of the bay where beta already works.
		const [monitor] = office().querySelectorAll<HTMLElement>('[style*="--art"]');
		expect(monitor).toHaveStyle({ left: '51px', top: '49px' });
	});

	it('should list all thirteen agents and count the ones out of the scene', () => {
		const feed: FakeFeed = fakeFeed();
		show(feed);

		feed.emit(
			ready(
				session(
					's1',
					Array.from({ length: 13 }, (_: unknown, index: number): AgentCall =>
						call(`c${index}`, 100 - index, { agentType: `agent-${index}` }),
					),
				),
			),
		);

		expect(within(team()).getAllByRole('button')).toHaveLength(13);
		expect(within(tree()).getAllByRole('treeitem', { name: /^agent-/ })).toHaveLength(13);
		expect(screen.getByText('+4')).toBeVisible();
		openTab('Sequência');
		expect(within(sequence()).getAllByRole('button', { name: /agent-/ })).toHaveLength(13);
	});
});

describe('Live when the project is changed', () => {
	afterEach(() => {
		window.location.hash = '';
		vi.unstubAllGlobals();
	});

	function feedOf(...sessions: Session[]): LiveFeed {
		return {
			subscribe: (listener: (update: LiveUpdate) => void): (() => void) => {
				listener(ready(...sessions));
				return (): void => undefined;
			},
		};
	}

	const optionsOf = (name: string): (string | null)[] =>
		within(screen.getByRole('combobox', { name }))
			.getAllByRole('option')
			.map((option: HTMLElement): string | null => option.getAttribute('value'));

	it('should carry no robot over when the project changes during a walk', async () => {
		let pending: FrameRequestCallback[] = [];
		let clock: number = 0;
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
			pending.push(callback);
			return pending.length;
		});
		vi.stubGlobal('cancelAnimationFrame', (): void => {
			pending = [];
		});
		const frames = (count: number): void => {
			for (let step: number = 0; step < count; step += 1) {
				const due: FrameRequestCallback[] = pending;
				pending = [];
				clock += 100;
				act((): void => due.forEach((run: FrameRequestCallback): void => run(clock)));
			}
		};
		const loja: FakeFeed = fakeFeed();
		const feeds: Record<string, LiveFeed> = {
			p1: loja,
			p2: feedOf(session('s3', [call('g', 30, { agentType: 'gamma' })])),
		};
		const catalog: FakeCatalog = fakeCatalog();
		catalog.list.mockResolvedValue([listed('p1', 'loja'), listed('p2', 'api')]);
		catalog.open.mockImplementation((id: string) =>
			Promise.resolve({
				status: 'ready',
				project: openedProject({}, { id, live: feeds[id] }),
			}),
		);
		window.location.hash = '#/p/p1/ao-vivo';
		render(<App supported catalog={catalog} />);
		await vi.waitFor((): void => expect(loja.subscribe).toHaveBeenCalled());
		loja.emit(ready(session('s1', [])));
		loja.emit(ready(session('s1', [call('a', 30)])));
		await screen.findByRole('option', { name: 'api' });
		const office = (): HTMLElement => screen.getByRole('region', { name: texts.live.office });
		const label = (name: string): HTMLElement | null => within(office()).queryByText(name);
		const before: string | undefined = label('alpha')?.style.cssText;
		frames(8);
		expect(label('alpha')?.style.cssText).not.toBe(before);
		expect(pending).toHaveLength(1);

		fireEvent.change(screen.getByRole('combobox', { name: texts.live.project }), {
			target: { value: 'p2' },
		});

		await screen.findByDisplayValue('api');
		expect(label('alpha')).not.toBeInTheDocument();
		const placed: string | undefined = label('gamma')?.style.cssText;
		expect(placed).toBeDefined();
		frames(8);
		expect(label('gamma')?.style.cssText).toBe(placed);
		expect(pending).toHaveLength(0);
	});

	it('should replace both the team and the session lists', async () => {
		const feeds: Record<string, LiveFeed> = {
			p1: feedOf(
				session('s1', [], { orchestratorType: 'tech-lead-agent' }),
				session('s2', [], { lastEventAt: ago(60) }),
			),
			p2: feedOf(session('s3', [], { orchestratorType: 'release-agent' })),
		};
		const catalog: FakeCatalog = fakeCatalog();
		catalog.list.mockResolvedValue([listed('p1', 'loja'), listed('p2', 'api')]);
		catalog.open.mockImplementation((id: string) =>
			Promise.resolve({
				status: 'ready',
				project: openedProject({}, { id, live: feeds[id] }),
			}),
		);
		window.location.hash = '#/p/p1/ao-vivo';
		render(<App supported catalog={catalog} />);
		await screen.findByRole('option', { name: 'api' });
		expect(optionsOf(texts.live.team)).toEqual(['tech-lead-agent', texts.live.orchestrator]);
		expect(optionsOf(texts.live.session)).toEqual(['s1']);

		fireEvent.change(screen.getByRole('combobox', { name: texts.live.project }), {
			target: { value: 'p2' },
		});

		await screen.findByDisplayValue('api');
		expect(window.location.hash).toBe('#/p/p2/ao-vivo');
		expect(optionsOf(texts.live.team)).toEqual(['release-agent']);
		expect(optionsOf(texts.live.session)).toEqual(['s3']);
	});
});

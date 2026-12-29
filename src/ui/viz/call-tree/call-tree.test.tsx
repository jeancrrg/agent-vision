import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import type { Roster } from '../../../domain/team-roster';
import { CallTree } from './call-tree';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function call(id: string, minute: number, overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id,
		agentType: id,
		callerId: null,
		requestId: 'r1',
		startedAt: `2026-01-01T10:0${minute}:00.000Z`,
		status: 'running',
		...overrides,
	};
}

function session(calls: AgentCall[], requests: Session['requests']): Session {
	return {
		id: 's1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:04:00.000Z',
		status: 'active',
		requests,
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const oneRequest: Session['requests'] = [
	{ id: 'r1', time: '2026-01-01T10:00:00.000Z', auto: false },
];

function show(
	calls: AgentCall[],
	onSelect: (id: string) => void = (): void => undefined,
	selectedId: string | null = null,
): HTMLElement {
	render(
		<CallTree
			session={session(calls, oneRequest)}
			now={NOW}
			selectedId={selectedId}
			onSelect={onSelect}
		/>,
	);
	return screen.getByRole('region', { name: 'Árvore de chamadas' });
}

const item = (name: string): HTMLElement =>
	screen.getByRole('treeitem', { name: new RegExp(`^${name}`) });
const missing = (name: string): void => {
	expect(
		screen.queryByRole('treeitem', { name: new RegExp(`^${name}`) }),
	).not.toBeInTheDocument();
};
const names = (): (string | null)[] =>
	screen
		.getAllByRole('treeitem')
		.map((node: HTMLElement): string | null => node.textContent?.split(' ')[0] ?? null);
const press = (name: string, key: string): boolean => {
	item(name).focus();
	return fireEvent.keyDown(item(name), { key });
};
const chevron = (region: HTMLElement): Element => {
	const element: Element | null = region.querySelector('[data-tree-toggle]');
	if (!element) throw new Error('chevron not found');
	return element;
};

const nested: AgentCall[] = [
	call('alpha', 1),
	call('beta', 2, { callerId: 'alpha' }),
	call('gamma', 3),
];

describe('CallTree', () => {
	it('should say no agent was called when the session has no requests nor calls', () => {
		render(
			<CallTree session={session([], [])} now={NOW} selectedId={null} onSelect={vi.fn()} />,
		);

		expect(screen.getByText('Nenhum agente foi chamado nesta sessão.')).toBeVisible();
		expect(screen.queryByRole('tree')).not.toBeInTheDocument();
	});

	it('should show only the orchestrator when the request has no calls', () => {
		show([]);

		expect(screen.getAllByRole('treeitem')).toHaveLength(1);
		expect(item('orquestrador')).toHaveTextContent('Sessão principal');
		expect(item('orquestrador')).not.toHaveAttribute('aria-expanded');
	});

	it('should name each tree after its request block', () => {
		show(nested);

		expect(
			screen.getByRole('tree', { name: /^Árvore de chamadas, Pedido 1 · \d{2}:\d{2}$/ }),
		).toBeInTheDocument();
		expect(screen.getByRole('heading', { level: 3, name: /^Pedido 1 · / })).toBeVisible();
		expect(screen.getByText('3 chamadas')).toBeVisible();
	});

	it('should nest called agents under the orchestrator and under their callers', () => {
		show(nested);

		expect(names()).toEqual(['orquestrador', 'alpha', 'beta', 'gamma']);
		expect(item('orquestrador')).toHaveAttribute('aria-level', '1');
		expect(item('alpha')).toHaveAttribute('aria-level', '2');
		expect(item('beta')).toHaveAttribute('aria-level', '3');
		expect(item('gamma')).toHaveAttribute('aria-level', '2');
	});

	it('should keep agents with an unknown caller in a separate tree', () => {
		show([call('alpha', 1), call('lost', 2, { callerId: undefined })]);

		const unknown: HTMLElement = screen.getByRole('tree', { name: 'Chamador desconhecido' });
		expect(within(unknown).getAllByRole('treeitem')).toHaveLength(1);
		expect(within(unknown).getByRole('treeitem')).toHaveAttribute('aria-level', '1');
		expect(unknown).not.toHaveTextContent('orquestrador');
		expect(
			within(screen.getByRole('tree', { name: /Pedido 1/ })).queryByRole('treeitem', {
				name: /^lost/,
			}),
		).not.toBeInTheDocument();
	});

	it('should omit the orchestrator tree when every call has an unknown caller', () => {
		show([call('lost', 2, { callerId: undefined })]);

		expect(screen.getAllByRole('tree')).toHaveLength(1);
		expect(screen.queryByRole('treeitem', { name: /^orquestrador/ })).not.toBeInTheDocument();
	});

	it('should show every parallel agent as active with description and running time', () => {
		show([
			call('alpha', 1, { description: 'Montar a tela' }),
			call('beta', 2, { description: 'Revisar o envio' }),
		]);

		expect(item('alpha')).toHaveTextContent(/Montar a tela.*Ativo 04:00/);
		expect(item('beta')).toHaveTextContent(/Revisar o envio.*Ativo 03:00/);
	});

	it('should show the final duration and tokens when the call is done', () => {
		show([
			call('alpha', 1, {
				status: 'done',
				endedAt: '2026-01-01T10:02:05.000Z',
				tokens: { input: 900, output: 50, cacheRead: 0, cacheWrite: 0 },
			}),
		]);

		expect(item('alpha')).toHaveTextContent('Concluído 1m05s');
		expect(item('alpha')).toHaveTextContent('950 tokens');
	});

	it('should say tokens are unavailable when a done call has none', () => {
		show([call('alpha', 1, { status: 'done', endedAt: '2026-01-01T10:02:00.000Z' })]);

		expect(item('alpha')).toHaveTextContent('tokens indisponíveis');
	});

	it('should not mention tokens when the call is still running', () => {
		show([call('alpha', 1)]);

		expect(item('alpha')).not.toHaveTextContent('tokens');
	});

	it('should show the lost state as text when the call has no signal', () => {
		show([call('alpha', 1, { status: 'no_signal' })]);

		expect(item('alpha')).toHaveTextContent('Sem sinal');
	});

	it('should report the chosen call and mark the selected one', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show([call('alpha', 1), call('beta', 2)], onSelect, 'alpha');

		fireEvent.click(item('beta'));

		expect(onSelect).toHaveBeenCalledExactlyOnceWith('beta');
		expect(item('alpha')).toHaveAttribute('aria-selected', 'true');
		expect(item('beta')).toHaveAttribute('aria-selected', 'false');
		expect(item('orquestrador')).toHaveAttribute('aria-selected', 'false');
	});

	it('should have a single tab stop on the first item when nothing is selected', () => {
		show(nested);

		expect(
			screen
				.getAllByRole('treeitem')
				.map((node: HTMLElement): string | null => node.getAttribute('tabindex')),
		).toEqual(['0', '-1', '-1', '-1']);
	});

	it('should put the tab stop on the selected call when there is one', () => {
		show(nested, undefined, 'gamma');

		expect(item('gamma')).toHaveAttribute('tabindex', '0');
		expect(item('orquestrador')).toHaveAttribute('tabindex', '-1');
	});

	it('should move the tab stop with the focus', () => {
		show(nested);

		fireEvent.focus(item('beta'));

		expect(item('beta')).toHaveAttribute('tabindex', '0');
		expect(item('orquestrador')).toHaveAttribute('tabindex', '-1');
	});

	it.each([
		['ArrowDown', 'alpha', 'beta'],
		['ArrowDown', 'gamma', 'gamma'],
		['ArrowUp', 'beta', 'alpha'],
		['ArrowUp', 'orquestrador', 'orquestrador'],
		['Home', 'gamma', 'orquestrador'],
		['End', 'orquestrador', 'gamma'],
		['ArrowRight', 'alpha', 'beta'],
		['ArrowRight', 'gamma', 'gamma'],
		['ArrowLeft', 'beta', 'alpha'],
		['ArrowLeft', 'gamma', 'orquestrador'],
	])(
		'should handle %s from %s by leaving the focus on %s',
		(key: string, from: string, to: string) => {
			show(nested);

			expect(press(from, key)).toBe(false);

			expect(item(to)).toHaveFocus();
		},
	);

	it('should not capture keys that are not tree navigation', () => {
		show(nested);

		expect(press('alpha', 'a')).toBe(true);
		expect(item('alpha')).toHaveFocus();
	});

	it('should collapse with ArrowLeft and expand with ArrowRight when the item has children', () => {
		show(nested);

		press('alpha', 'ArrowLeft');
		expect(item('alpha')).toHaveAttribute('aria-expanded', 'false');
		missing('beta');
		expect(item('alpha')).toHaveFocus();

		press('alpha', 'ArrowRight');
		expect(item('alpha')).toHaveAttribute('aria-expanded', 'true');
		expect(item('beta')).toBeInTheDocument();
		expect(item('alpha')).toHaveFocus();
	});

	it('should skip collapsed descendants when moving down', () => {
		show(nested);
		press('alpha', 'ArrowLeft');

		press('alpha', 'ArrowDown');

		expect(item('gamma')).toHaveFocus();
	});

	it('should toggle the whole tree without selecting a call when the orchestrator is clicked', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show(nested, onSelect);

		fireEvent.click(item('orquestrador'));

		expect(screen.getAllByRole('treeitem')).toHaveLength(1);
		expect(item('orquestrador')).toHaveAttribute('aria-expanded', 'false');
		fireEvent.click(item('orquestrador'));
		expect(screen.getAllByRole('treeitem')).toHaveLength(4);
		expect(onSelect).not.toHaveBeenCalled();
	});

	it('should return the tab stop to a visible item when the focused one is hidden', () => {
		show(nested);
		fireEvent.focus(item('beta'));

		fireEvent.click(item('orquestrador'));

		expect(item('orquestrador')).toHaveAttribute('tabindex', '0');
	});

	it('should offer a chevron, hidden from assistive technology, only on calls with children', () => {
		const region: HTMLElement = show(nested);

		const toggles: NodeListOf<Element> = region.querySelectorAll('[data-tree-toggle]');
		expect(toggles).toHaveLength(1);
		expect(toggles[0]).toHaveAttribute('aria-hidden', 'true');
		expect(toggles[0]?.parentElement).toContainElement(item('alpha'));
	});

	it('should toggle the children without selecting the call when the chevron is clicked', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		const region: HTMLElement = show(nested, onSelect);

		fireEvent.click(chevron(region));

		missing('beta');
		expect(item('alpha')).toHaveFocus();
		fireEvent.click(chevron(region));
		expect(item('beta')).toBeInTheDocument();
		expect(onSelect).not.toHaveBeenCalled();
	});

	it('should cancel the mouse down on the chevron so it does not steal the focus', () => {
		const region: HTMLElement = show(nested);

		expect(fireEvent.mouseDown(chevron(region))).toBe(false);
	});

	it('should list the agents that were never called below the requests', () => {
		const roster: Roster = {
			waitingFor: 0,
			agents: [
				{ agentType: 'alpha', state: 'running', lost: false, call: call('alpha', 1) },
				{ agentType: 'delta', state: 'never_called', lost: false, call: undefined },
			],
		};
		render(
			<CallTree
				session={session([call('alpha', 1)], oneRequest)}
				roster={roster}
				now={NOW}
				selectedId={null}
				onSelect={vi.fn()}
			/>,
		);

		const list: HTMLElement = screen.getByRole('list', { name: 'Ainda não chamados' });
		expect(within(list).getAllByRole('listitem')).toHaveLength(1);
		expect(list).toHaveTextContent('delta');
		expect(list).toHaveTextContent('Nunca chamado');
		expect(list).not.toHaveTextContent('alpha');
	});

	it('should omit the never called group when every agent was called', () => {
		render(
			<CallTree
				session={session([call('alpha', 1)], oneRequest)}
				roster={{ waitingFor: 0, agents: [] }}
				now={NOW}
				selectedId={null}
				onSelect={vi.fn()}
			/>,
		);

		expect(screen.queryByText('Ainda não chamados')).not.toBeInTheDocument();
	});
});

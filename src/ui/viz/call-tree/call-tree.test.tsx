import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import { CallTree } from './call-tree';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function call(id: string, minute: number, overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id,
		agentType: id,
		callerId: null,
		startedAt: `2026-01-01T10:0${minute}:00.000Z`,
		status: 'running',
		...overrides,
	};
}

function session(calls: AgentCall[]): Session {
	return {
		id: 's1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:04:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

function show(
	calls: AgentCall[],
	onSelect: (id: string) => void = (): void => undefined,
	selectedId: string | null = null,
): HTMLElement {
	render(
		<CallTree session={session(calls)} now={NOW} selectedId={selectedId} onSelect={onSelect} />,
	);
	return screen.getByRole('group', { name: 'Árvore de chamadas' });
}

const itemOf = (name: string): HTMLElement =>
	screen
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.closest<HTMLElement>('[role="listitem"]')!;

describe('CallTree', () => {
	it('should show only the orchestrator when the session has no calls', () => {
		const tree: HTMLElement = show([]);

		expect(tree).toHaveTextContent('Orquestrador');
		expect(tree).toHaveTextContent('Sessão principal');
		expect(within(tree).queryByRole('button')).not.toBeInTheDocument();
		expect(tree).not.toHaveTextContent('Chamador desconhecido');
	});

	it('should nest called agents under the orchestrator and under their callers', () => {
		const tree: HTMLElement = show([
			call('alpha', 1),
			call('beta', 2, { callerId: 'alpha' }),
			call('gamma', 3),
		]);

		const root: HTMLElement = within(tree).getAllByRole('listitem')[0]!;
		expect(root).toHaveTextContent('Orquestrador');
		expect(root).toContainElement(itemOf('alpha'));
		expect(root).toContainElement(itemOf('gamma'));
		expect(itemOf('alpha')).toContainElement(itemOf('beta'));
		expect(itemOf('gamma')).not.toContainElement(itemOf('beta'));
	});

	it('should keep agents with an unknown caller outside the orchestrator branch', () => {
		const tree: HTMLElement = show([
			call('alpha', 1),
			call('lost', 2, { callerId: undefined }),
		]);

		const root: HTMLElement = within(tree).getAllByRole('listitem')[0]!;
		expect(root).not.toContainElement(itemOf('lost'));
		const unknown: HTMLElement =
			itemOf('lost').parentElement!.closest<HTMLElement>('[role="listitem"]')!;
		expect(unknown).toHaveTextContent('Chamador desconhecido');
		expect(unknown).not.toHaveTextContent('Orquestrador');
	});

	it('should show every parallel agent as active with description and running time', () => {
		show([
			call('alpha', 1, { description: 'Montar a tela' }),
			call('beta', 2, { description: 'Revisar o envio' }),
		]);

		const alpha: HTMLElement = screen.getByRole('button', { name: /^alpha/ });
		expect(alpha).toHaveTextContent('Montar a tela');
		expect(alpha).toHaveTextContent('Ativo · 04:00');
		expect(screen.getByRole('button', { name: /^beta/ })).toHaveTextContent('Ativo · 03:00');
	});

	it('should show the final duration and tokens when the call is done', () => {
		show([
			call('alpha', 1, {
				status: 'done',
				endedAt: '2026-01-01T10:02:05.000Z',
				tokens: { input: 900, output: 50, cacheRead: 0, cacheWrite: 0 },
			}),
		]);

		const node: HTMLElement = screen.getByRole('button', { name: /^alpha/ });
		expect(node).toHaveTextContent('Concluído · 1m05s');
		expect(node).toHaveTextContent('950 tokens');
	});

	it('should say tokens are unavailable when a done call has none', () => {
		show([call('alpha', 1, { status: 'done', endedAt: '2026-01-01T10:02:00.000Z' })]);

		expect(screen.getByRole('button', { name: /^alpha/ })).toHaveTextContent(
			'tokens indisponíveis',
		);
	});

	it('should show the lost state as text when the call has no signal', () => {
		show([call('alpha', 1, { status: 'no_signal' })]);

		expect(screen.getByRole('button', { name: /^alpha/ })).toHaveTextContent('Sem sinal');
	});

	it('should report the chosen call and mark the selected one', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show([call('alpha', 1), call('beta', 2)], onSelect, 'alpha');

		fireEvent.click(screen.getByRole('button', { name: /^beta/ }));

		expect(onSelect).toHaveBeenCalledWith('beta');
		expect(screen.getByRole('button', { name: /^alpha/ })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(screen.getByRole('button', { name: /^beta/ })).toHaveAttribute(
			'aria-pressed',
			'false',
		);
	});
});

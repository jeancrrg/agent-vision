import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, CallStatus } from '../../../domain/session';
import type { Roster, RosterEntry, RosterState } from '../../../domain/team-roster';
import { TeamRoster, type RosterFilter } from './team-roster';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function call(status: CallStatus, overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id: 'c',
		agentType: 'alpha',
		status,
		startedAt: '2026-01-01T10:00:00.000Z',
		...overrides,
	};
}

function entry(
	agentType: string,
	state: RosterState,
	overrides: Partial<RosterEntry> = {},
): RosterEntry {
	return {
		agentType,
		state,
		lost: state === 'no_signal',
		call: state === 'never_called' ? undefined : call(state, { id: agentType }),
		...overrides,
	};
}

interface Options {
	waitingFor?: number;
	filter?: RosterFilter;
	selectedAgent?: string;
	lastEventAt?: string;
	onSelect?: (id: string) => void;
}

function show(agents: RosterEntry[], options: Options = {}): HTMLElement {
	const roster: Roster = { agents, waitingFor: options.waitingFor ?? 0 };
	render(
		<TeamRoster
			roster={roster}
			now={NOW}
			lastEventAt={options.lastEventAt}
			filter={options.filter}
			selectedAgent={options.selectedAgent}
			onSelect={options.onSelect}
		/>,
	);
	return screen.getByRole('region', { name: 'Time' });
}

const group = (name: string): HTMLElement => screen.getByRole('group', { name });
const groupNames = (): (string | null)[] =>
	screen
		.queryAllByRole('group')
		.map((item: HTMLElement): string | null => item.firstElementChild?.textContent ?? null);
const item = (name: RegExp): HTMLElement => screen.getByRole('button', { name });

describe('TeamRoster', () => {
	it('should show only the orchestrator, outside any group, when the team is empty', () => {
		const region: HTMLElement = show([]);

		expect(region).toHaveTextContent('orquestrador');
		expect(region).toHaveTextContent('Sessão principal');
		expect(groupNames()).toEqual([]);
		expect(within(region).queryByRole('button')).not.toBeInTheDocument();
	});

	it('should group agents by state in a fixed order with counts', () => {
		show([
			entry('never', 'never_called'),
			entry('finished', 'done', { call: call('done', { endedAt: NOW.toISOString() }) }),
			entry('lost', 'no_signal'),
			entry('busy', 'running'),
			entry('busy-too', 'running'),
		]);

		expect(groupNames()).toEqual([
			'Ativos · 2',
			'Sem sinal · 1',
			'Concluídos · 1',
			'Nunca chamados · 1',
		]);
		expect(group('Nunca chamados · 1')).toHaveTextContent('Na área de descanso');
		expect(group('Nunca chamados · 1')).toHaveTextContent('Nunca chamado');
		expect(group('Concluídos · 1')).toHaveTextContent('Terminou em 5m00s');
		expect(group('Concluídos · 1')).toHaveTextContent('Concluído');
		expect(group('Ativos · 2')).toHaveTextContent('Em execução');
		expect(group('Ativos · 2')).toHaveTextContent('Ativo');
	});

	it('should show the task description when the running call has one', () => {
		show([
			entry('busy', 'running', { call: call('running', { description: 'Montar a tela' }) }),
		]);

		expect(item(/^busy/)).toHaveTextContent('Montar a tela');
		expect(item(/^busy/)).not.toHaveTextContent('Em execução');
	});

	it('should count the silence from the last event when the agent has no signal', () => {
		show([entry('lost', 'no_signal')], { lastEventAt: '2026-01-01T10:03:30.000Z' });

		expect(item(/^lost/)).toHaveTextContent('Último evento há 1m30s');
	});

	it('should count the silence from the call start when the session has no last event', () => {
		show([entry('lost', 'no_signal')]);

		expect(item(/^lost/)).toHaveTextContent('Último evento há 5m00s');
	});

	it('should never show a negative silence when the last event is ahead of the clock', () => {
		show([entry('lost', 'no_signal')], { lastEventAt: '2026-01-01T10:06:00.000Z' });

		expect(item(/^lost/)).toHaveTextContent('Último evento há 0s');
	});

	it.each([
		[1, 'Esperando 1 chamada'],
		[3, 'Esperando 3 chamadas'],
	])(
		'should list the orchestrator as waiting when it awaits %i calls',
		(count: number, text: string) => {
			show([], { waitingFor: count });

			expect(groupNames()).toEqual(['Aguardando · 1']);
			expect(group('Aguardando · 1')).toHaveTextContent(text);
			expect(screen.getAllByText('orquestrador')).toHaveLength(1);
		},
	);

	it('should place the waiting group between active and no signal when all exist', () => {
		show([entry('lost', 'no_signal'), entry('busy', 'running')], { waitingFor: 1 });

		expect(groupNames()).toEqual(['Ativos · 1', 'Aguardando · 1', 'Sem sinal · 1']);
	});

	it('should keep a visible lost mark when a lost agent is running again', () => {
		show([entry('beta', 'running', { lost: true })]);

		expect(item(/^beta/)).toHaveTextContent('Em execução · teve chamada sem sinal');
	});

	it('should not repeat the lost mark when the agent is already in the lost group', () => {
		show([entry('beta', 'no_signal')]);

		expect(item(/^beta/)).not.toHaveTextContent('teve chamada sem sinal');
	});

	it('should report the call of the agent when its item is chosen', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show([entry('beta', 'running')], { onSelect });

		fireEvent.click(item(/^beta/));

		expect(onSelect).toHaveBeenCalledExactlyOnceWith('beta');
		expect(item(/^beta/)).toHaveAttribute('data-call-id', 'beta');
	});

	it('should not offer a button when the agent was never called', () => {
		show([entry('never', 'never_called')]);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('should mark only the item of the selected agent as current', () => {
		show([entry('alpha', 'running'), entry('beta', 'running')], { selectedAgent: 'beta' });

		expect(item(/^beta/)).toHaveAttribute('aria-current', 'true');
		expect(item(/^alpha/)).not.toHaveAttribute('aria-current');
	});

	it('should keep only running agents and hide the orchestrator when filtered by active', () => {
		const region: HTMLElement = show(
			[entry('busy', 'running'), entry('lost', 'no_signal'), entry('never', 'never_called')],
			{ filter: 'active', waitingFor: 1 },
		);

		expect(groupNames()).toEqual(['Ativos · 1']);
		expect(region).not.toHaveTextContent('orquestrador');
	});

	it('should keep every agent with a lost call when filtered by no signal', () => {
		show(
			[
				entry('busy', 'running', { lost: true }),
				entry('lost', 'no_signal'),
				entry('fine', 'running'),
			],
			{ filter: 'noSignal' },
		);

		expect(groupNames()).toEqual(['Ativos · 1', 'Sem sinal · 1']);
		expect(screen.queryByRole('button', { name: /^fine/ })).not.toBeInTheDocument();
	});

	it.each(['active', 'noSignal'] as const)(
		'should say no agent matches when the %s filter is empty',
		(filter: RosterFilter) => {
			show([entry('never', 'never_called')], { filter });

			expect(screen.getByText('Nenhum agente neste filtro.')).toBeVisible();
			expect(groupNames()).toEqual([]);
		},
	);
});

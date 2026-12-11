import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AgentCall, CallStatus } from '../../../domain/session';
import type { Roster, RosterEntry, RosterState } from '../../../domain/team-roster';
import { TeamRoster } from './team-roster';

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
		call: state === 'never_called' ? undefined : call(state),
		...overrides,
	};
}

function show(agents: RosterEntry[], waitingFor: number = 0): HTMLElement {
	const roster: Roster = { agents, waitingFor };
	render(<TeamRoster roster={roster} now={NOW} />);
	return screen.getByRole('region', { name: 'Time' });
}

const rowOf = (name: string): HTMLElement => screen.getByText(name).closest('li')!;

const headings = (): (string | null)[] =>
	screen
		.queryAllByRole('heading', { level: 3 })
		.map((heading: HTMLElement): string | null => heading.textContent);

describe('TeamRoster', () => {
	it('should show only the orchestrator when the team is empty', () => {
		const region: HTMLElement = show([]);

		expect(within(region).getAllByRole('listitem')).toHaveLength(1);
		expect(rowOf('Orquestrador')).toHaveTextContent('Sessão principal');
		expect(headings()).toEqual([]);
	});

	it('should group agents by state in a fixed order with counts', () => {
		show([
			entry('never', 'never_called'),
			entry('finished', 'done', { call: call('done', { endedAt: NOW.toISOString() }) }),
			entry('lost', 'no_signal'),
			entry('busy', 'running'),
			entry('busy-too', 'running'),
		]);

		expect(headings()).toEqual([
			'Ativos · 2',
			'Sem sinal · 1',
			'Concluídos · 1',
			'Nunca chamados · 1',
		]);
		expect(rowOf('never')).toHaveTextContent('Não chamado nesta sessão');
		expect(rowOf('never')).toHaveTextContent('Nunca chamado');
		expect(rowOf('finished')).toHaveTextContent('Terminou em 5m00s');
		expect(rowOf('finished')).toHaveTextContent('Concluído');
		expect(rowOf('lost')).toHaveTextContent('Término não recebido');
		expect(rowOf('busy')).toHaveTextContent('Em execução');
		expect(rowOf('busy')).toHaveTextContent('Ativo');
	});

	it('should show the task description when the running call has one', () => {
		show([
			entry('busy', 'running', { call: call('running', { description: 'Montar a tela' }) }),
		]);

		expect(rowOf('busy')).toHaveTextContent('Montar a tela');
	});

	it.each([
		[1, 'Esperando 1 chamada'],
		[3, 'Esperando 3 chamadas'],
	])(
		'should list the orchestrator as waiting when it awaits %i calls',
		(count: number, text: string) => {
			show([], count);

			expect(headings()).toEqual(['Aguardando · 1']);
			expect(screen.getByText(text)).toBeVisible();
			expect(screen.getAllByText('Orquestrador')).toHaveLength(1);
		},
	);

	it('should keep a visible lost mark when a lost agent is running again', () => {
		show([entry('beta', 'running', { lost: true })]);

		expect(rowOf('beta')).toHaveTextContent('Ativo');
		expect(within(rowOf('beta')).getByText('Sem sinal')).toBeVisible();
	});

	it('should not repeat the lost mark when the agent is already in the lost group', () => {
		show([entry('beta', 'no_signal')]);

		expect(within(rowOf('beta')).getAllByText('Sem sinal')).toHaveLength(1);
	});
});

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session, SessionStatus } from '../../../domain/session';
import type { Roster, RosterEntry, RosterState } from '../../../domain/team-roster';
import type { RosterFilter } from '../team-roster/team-roster';
import { FilterBar } from './filter-bar';

const NOW: Date = new Date(2026, 0, 2, 15, 0);

function session(id: string, status: SessionStatus, start: Date): Session {
	return {
		id,
		startedAt: start.toISOString(),
		lastEventAt: NOW.toISOString(),
		status,
		requests: [],
		calls: ['a', 'b', 'c'].map((callId: string): AgentCall => ({
			id: callId,
			agentType: 'alpha',
			status: 'running',
			startedAt: start.toISOString(),
		})),
		tokensTotal: { input: 12_300, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

function entry(agentType: string, state: RosterState, lost: boolean = false): RosterEntry {
	const call: AgentCall = {
		id: agentType,
		agentType,
		status: state,
		startedAt: NOW.toISOString(),
	};
	return { agentType, state, lost, call };
}

interface Handlers {
	onProject: Mock<(id: string) => void>;
	onTeam: Mock<(team: string) => void>;
	onSession: Mock<(id: string) => void>;
	onFilter: Mock<(filter: RosterFilter | null) => void>;
}

function show(agents: RosterEntry[], filter: RosterFilter | null = null): Handlers {
	const handlers: Handlers = {
		onProject: vi.fn<(id: string) => void>(),
		onTeam: vi.fn<(team: string) => void>(),
		onSession: vi.fn<(id: string) => void>(),
		onFilter: vi.fn<(filter: RosterFilter | null) => void>(),
	};
	const sessions: Session[] = [
		session('s1', 'active', new Date(2026, 0, 2, 14, 2)),
		session('s2', 'inactive', new Date(2026, 0, 2, 9, 30)),
		session('s3', 'ended', new Date(2026, 0, 1, 18, 15)),
	];
	const roster: Roster = { agents, waitingFor: 0 };
	render(
		<FilterBar
			projectId="p1"
			projects={[
				{ id: 'p1', label: 'loja' },
				{ id: 'p2', label: 'blog' },
			]}
			sessions={sessions}
			session={sessions[0] ?? session('s1', 'active', NOW)}
			roster={roster}
			now={NOW}
			filter={filter}
			{...handlers}
		/>,
	);
	return handlers;
}

const counters = (): (string | null)[] =>
	screen.getAllByRole('listitem').map((item: HTMLElement): string | null => item.textContent);
const select = (name: string): HTMLElement => screen.getByRole('combobox', { name });

describe('FilterBar', () => {
	it('should offer the project, team and session selects', () => {
		show([]);

		expect(screen.getAllByRole('combobox')).toHaveLength(3);
		expect(select('Projeto')).toHaveValue('p1');
		expect(select('Time')).toHaveValue('Orquestrador');
		expect(select('Sessão')).toHaveValue('s1');
	});

	it('should label each session with its start and state', () => {
		show([]);

		expect(
			within(select('Sessão'))
				.getAllByRole('option')
				.map((option: HTMLElement): string | null => option.textContent),
		).toEqual([
			'hoje 14:02 · ao vivo',
			'hoje 09:30 · sem atividade',
			'01/01 18:15 · encerrada',
		]);
	});

	it('should count active agents instead of active calls', () => {
		show([entry('alpha', 'running'), entry('beta', 'running'), entry('gamma', 'done')]);

		expect(counters()).toEqual(['2 ativos', '3 chamadas', '12,3 mil tokens']);
	});

	it('should use the singular when one agent is active', () => {
		show([entry('alpha', 'running')]);

		expect(counters()[0]).toBe('1 ativo');
	});

	it('should hide the no signal counter when no agent lost a call', () => {
		show([entry('alpha', 'running')]);

		expect(screen.queryByRole('button', { name: /sem sinal/ })).not.toBeInTheDocument();
	});

	it('should count agents with a lost call, even when they are running again', () => {
		show([entry('alpha', 'running', true), entry('beta', 'no_signal', true)]);

		expect(screen.getByRole('button', { name: '2 sem sinal' })).toBeVisible();
	});

	it('should keep the no signal counter while its filter is on, so it can be turned off', () => {
		const { onFilter }: Handlers = show([entry('alpha', 'running')], 'noSignal');

		fireEvent.click(screen.getByRole('button', { name: '0 sem sinal' }));

		expect(onFilter).toHaveBeenCalledExactlyOnceWith(null);
	});

	it('should make only the active and no signal counters interactive', () => {
		show([entry('alpha', 'no_signal', true)]);

		expect(
			screen.getAllByRole('button').map((button: HTMLElement): string | null => {
				return button.textContent;
			}),
		).toEqual(['0 ativos', '1 sem sinal']);
	});

	it.each<[string, RosterFilter | null, string, RosterFilter | null]>([
		['turn on', null, '1 ativo', 'active'],
		['turn off', 'active', '1 ativo', null],
		['switch', 'noSignal', '1 ativo', 'active'],
		['turn on', null, '1 sem sinal', 'noSignal'],
		['switch', 'active', '1 sem sinal', 'noSignal'],
	])(
		'should %s the filter when the current one is %s and "%s" is clicked',
		(_: string, current: RosterFilter | null, name: string, expected: RosterFilter | null) => {
			const { onFilter }: Handlers = show(
				[entry('alpha', 'running'), entry('beta', 'no_signal', true)],
				current,
			);

			fireEvent.click(screen.getByRole('button', { name }));

			expect(onFilter).toHaveBeenCalledExactlyOnceWith(expected);
		},
	);

	it('should expose the applied filter as the pressed counter', () => {
		show([entry('alpha', 'running'), entry('beta', 'no_signal', true)], 'active');

		expect(screen.getByRole('button', { name: '1 ativo' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(screen.getByRole('button', { name: '1 sem sinal' })).toHaveAttribute(
			'aria-pressed',
			'false',
		);
	});

	it('should change the session at once', () => {
		const { onSession }: Handlers = show([]);

		fireEvent.change(select('Sessão'), { target: { value: 's2' } });

		expect(onSession).toHaveBeenCalledExactlyOnceWith('s2');
	});

	it('should not leave the project while the list is browsed by keyboard', () => {
		const { onProject }: Handlers = show([]);

		fireEvent.keyDown(select('Projeto'), { key: 'ArrowDown' });
		fireEvent.change(select('Projeto'), { target: { value: 'p2' } });
		expect(onProject).not.toHaveBeenCalled();

		fireEvent.keyDown(select('Projeto'), { key: 'Enter' });

		expect(onProject).toHaveBeenCalledExactlyOnceWith('p2');
	});
});

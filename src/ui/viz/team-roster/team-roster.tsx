import { useId } from 'react';
import { callDurationMs } from '../../../domain/session';
import type { Roster, RosterEntry, RosterState } from '../../../domain/team-roster';
import { formatDuration } from '../../format';
import { SidebarGroup } from '../../kit/sidebar-group/sidebar-group';
import { SidebarItem } from '../../kit/sidebar-item/sidebar-item';
import type { BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './team-roster.module.css';

export type RosterFilter = 'active' | 'noSignal';

type Group = 'running' | 'waiting' | 'no_signal' | 'done' | 'never_called';

interface TeamRosterProps {
	roster: Roster;
	now: Date;
	lastEventAt?: string | undefined;
	filter?: RosterFilter | null | undefined;
	selectedAgent?: string | null | undefined;
	onSelect?: ((callId: string) => void) | undefined;
}

const groups: readonly Group[] = ['running', 'waiting', 'no_signal', 'done', 'never_called'];

const badges: Record<RosterState, BadgeState> = {
	running: 'active',
	no_signal: 'noSignal',
	done: 'done',
	never_called: 'neverCalled',
};

const filters: Record<RosterFilter, (entry: RosterEntry) => boolean> = {
	active: (entry: RosterEntry): boolean => entry.state === 'running',
	noSignal: (entry: RosterEntry): boolean => entry.lost,
};

function actionOf(
	{ state, call }: RosterEntry,
	now: Date,
	lastEventAt: string | undefined,
): string {
	if (state === 'never_called' || !call) return texts.live.neverCalled;
	if (state === 'running') return call.description ?? texts.live.running;
	if (state === 'done') return texts.live.finishedIn(formatDuration(callDurationMs(call, now)));
	const since: number = now.getTime() - Date.parse(lastEventAt ?? call.startedAt);
	return texts.live.lastEventAgo(formatDuration(Math.max(0, since)));
}

function Orchestrator({ waitingFor }: { waitingFor: number }): React.JSX.Element {
	return (
		<SidebarItem
			agentType={null}
			name={texts.live.orchestrator}
			action={waitingFor > 0 ? texts.live.waitingFor(waitingFor) : texts.live.mainSession}
			state={waitingFor > 0 ? 'idle' : undefined}
			interactive={false}
		/>
	);
}

export function TeamRoster({
	roster,
	now,
	lastEventAt,
	filter,
	selectedAgent,
	onSelect,
}: TeamRosterProps): React.JSX.Element {
	const titleId: string = useId();
	const agents: RosterEntry[] = filter ? roster.agents.filter(filters[filter]) : roster.agents;
	const waiting: boolean = roster.waitingFor > 0;

	function item(entry: RosterEntry): React.JSX.Element {
		const action: string = actionOf(entry, now, lastEventAt);
		const { call }: RosterEntry = entry;
		return (
			<SidebarItem
				key={entry.agentType}
				agentType={entry.agentType}
				name={entry.agentType}
				action={
					entry.lost && entry.state !== 'no_signal'
						? texts.live.lostBefore(action)
						: action
				}
				state={badges[entry.state]}
				interactive={call !== undefined}
				selected={entry.agentType === selectedAgent}
				data-call-id={call?.id}
				onClick={() => (call ? onSelect?.(call.id) : undefined)}
			/>
		);
	}

	return (
		<section aria-labelledby={titleId} tabIndex={0} className={styles.roster}>
			<h2 id={titleId} className={styles.hidden}>
				{texts.live.team}
			</h2>
			{filter && agents.length === 0 ? (
				<p className={styles.empty}>{texts.live.noneInFilter}</p>
			) : null}
			{!filter && !waiting ? <Orchestrator waitingFor={0} /> : null}
			{groups.map((group: Group) => {
				if (group === 'waiting') {
					return waiting && !filter ? (
						<SidebarGroup key={group} label={`${texts.live.groups.waiting} · 1`}>
							<Orchestrator waitingFor={roster.waitingFor} />
						</SidebarGroup>
					) : null;
				}
				const entries: RosterEntry[] = agents.filter(
					(entry: RosterEntry): boolean => entry.state === group,
				);
				if (entries.length === 0) return null;
				return (
					<SidebarGroup
						key={group}
						label={`${texts.live.groups[group]} · ${entries.length}`}
					>
						{entries.map(item)}
					</SidebarGroup>
				);
			})}
		</section>
	);
}

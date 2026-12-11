import { useId } from 'react';
import { callDurationMs } from '../../../domain/session';
import type { Roster, RosterEntry, RosterState } from '../../../domain/team-roster';
import { formatDuration } from '../../format';
import { AgentAvatar } from '../../kit/agent-avatar/agent-avatar';
import { StateBadge, type BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './team-roster.module.css';

type Group = 'running' | 'waiting' | 'no_signal' | 'done' | 'never_called';

interface Row {
	key: string;
	agentType: string | null;
	name: string;
	subtitle: string;
	badge?: BadgeState | undefined;
	lost?: boolean | undefined;
}

const groups: readonly Group[] = ['running', 'waiting', 'no_signal', 'done', 'never_called'];

const badges: Record<RosterState, BadgeState> = {
	running: 'active',
	no_signal: 'noSignal',
	done: 'done',
	never_called: 'neverCalled',
};

function subtitleOf({ state, call }: RosterEntry, now: Date): string {
	if (state === 'never_called' || !call) return texts.live.neverCalled;
	if (state === 'running') return call.description ?? texts.live.running;
	if (state === 'no_signal') return texts.live.noEnd;
	return texts.live.finishedIn(formatDuration(callDurationMs(call, now)));
}

function rowOf(entry: RosterEntry, now: Date): Row {
	return {
		key: entry.agentType,
		agentType: entry.agentType,
		name: entry.agentType,
		subtitle: subtitleOf(entry, now),
		badge: badges[entry.state],
		lost: entry.lost && entry.state !== 'no_signal',
	};
}

function orchestratorRow(waitingFor: number): Row {
	return {
		key: '',
		agentType: null,
		name: texts.live.orchestrator,
		subtitle: waitingFor > 0 ? texts.live.waitingFor(waitingFor) : texts.live.mainSession,
		badge: waitingFor > 0 ? 'idle' : undefined,
	};
}

function RosterRow({ row }: { row: Row }): React.JSX.Element {
	const { agentType, name, subtitle, badge, lost }: Row = row;

	return (
		<li className={styles.row}>
			<AgentAvatar agentType={agentType} size="md" off={badge === 'noSignal'} />
			<span className={styles.text}>
				<span className={styles.name}>{name}</span>
				<span className={styles.subtitle} title={subtitle}>
					{subtitle}
				</span>
				{lost ? <StateBadge state="noSignal" variant="plain" /> : null}
			</span>
			{badge ? <StateBadge state={badge} variant="icon" /> : null}
		</li>
	);
}

export function TeamRoster({ roster, now }: { roster: Roster; now: Date }): React.JSX.Element {
	const titleId: string = useId();
	const orchestrator: Row = orchestratorRow(roster.waitingFor);
	const rowsOf = (group: Group): Row[] => {
		if (group === 'waiting') return roster.waitingFor > 0 ? [orchestrator] : [];
		return roster.agents
			.filter((entry: RosterEntry): boolean => entry.state === group)
			.map((entry: RosterEntry): Row => rowOf(entry, now));
	};

	return (
		<section aria-labelledby={titleId} tabIndex={0} className={styles.roster}>
			<h2 id={titleId} className={styles.hidden}>
				{texts.live.team}
			</h2>
			{roster.waitingFor > 0 ? null : (
				<ul className={styles.list}>
					<RosterRow row={orchestrator} />
				</ul>
			)}
			{groups.map((group: Group) => {
				const rows: Row[] = rowsOf(group);
				if (rows.length === 0) return null;
				return (
					<div key={group}>
						<h3 className={styles.group}>
							{`${texts.live.groups[group]} · ${rows.length}`}
						</h3>
						<ul className={styles.list}>
							{rows.map((row: Row) => (
								<RosterRow key={row.key} row={row} />
							))}
						</ul>
					</div>
				);
			})}
		</section>
	);
}

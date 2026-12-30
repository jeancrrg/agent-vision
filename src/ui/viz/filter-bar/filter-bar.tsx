import { tokenTotal, type Session } from '../../../domain/session';
import type { Roster, RosterEntry } from '../../../domain/team-roster';
import { formatStart, formatTokens, orchestratorName } from '../../format';
import { CounterChip } from '../../kit/counter-chip/counter-chip';
import { BranchIcon, PlayIcon, WarningIcon } from '../../kit/icons/icons';
import { SelectField, type SelectOption } from '../../kit/select-field/select-field';
import { texts } from '../../texts';
import type { RosterFilter } from '../team-roster/team-roster';
import styles from './filter-bar.module.css';

interface FilterBarProps {
	projectId: string;
	projects: readonly SelectOption[];
	sessions: readonly Session[];
	session: Session;
	roster: Roster;
	now: Date;
	filter: RosterFilter | null;
	onProject: (id: string) => void;
	onTeam: (team: string) => void;
	onSession: (id: string) => void;
	onFilter: (filter: RosterFilter | null) => void;
}

function optionOf({ id, startedAt, status }: Session, now: Date): SelectOption {
	const labels: Record<Session['status'], (start: string) => string> = {
		active: texts.live.sessionOption,
		inactive: texts.live.inactiveSessionOption,
		ended: texts.live.endedSessionOption,
	};
	return { id, label: labels[status](formatStart(startedAt, now)) };
}

// The empty mark keeps room beside each selector for a future indicator.
function Selector({ children }: { children: React.ReactNode }): React.JSX.Element {
	return (
		<div className={styles.selector}>
			{children}
			<span aria-hidden="true" className={styles.mark} />
		</div>
	);
}

export function FilterBar({
	projectId,
	projects,
	sessions,
	session,
	roster,
	now,
	filter,
	onProject,
	onTeam,
	onSession,
	onFilter,
}: FilterBarProps): React.JSX.Element {
	const active: number = roster.agents.filter(
		(entry: RosterEntry): boolean => entry.state === 'running',
	).length;
	const lost: number = roster.agents.filter((entry: RosterEntry): boolean => entry.lost).length;
	const toggle = (next: RosterFilter): void => onFilter(filter === next ? null : next);
	const team: string = orchestratorName(session);
	const teams: SelectOption[] = [...new Set<string>(sessions.map(orchestratorName))].map(
		(name: string): SelectOption => ({ id: name, label: name }),
	);

	return (
		<section aria-label={texts.live.bar} className={styles.bar}>
			<Selector>
				<SelectField
					label={texts.live.project}
					value={projectId}
					options={projects}
					size="md"
					confirm
					onChange={onProject}
				/>
			</Selector>
			<Selector>
				<SelectField
					label={texts.live.team}
					value={team}
					options={teams}
					size="sm"
					confirm
					onChange={onTeam}
				/>
			</Selector>
			<Selector>
				<SelectField
					label={texts.live.session}
					value={session.id}
					options={sessions
						.filter((item: Session): boolean => orchestratorName(item) === team)
						.map((item: Session): SelectOption => optionOf(item, now))}
					size="lg"
					confirm
					onChange={onSession}
				/>
			</Selector>
			<ul className={styles.counters}>
				<li>
					<CounterChip
						state="active"
						icon={<PlayIcon />}
						count={active}
						label={texts.live.activeCount(active)}
						selected={filter === 'active'}
						onClick={() => toggle('active')}
					/>
				</li>
				<li>
					<CounterChip
						interactive={false}
						icon={<BranchIcon />}
						count={session.calls.length}
						label={texts.live.callCount(session.calls.length)}
					/>
				</li>
				<li>
					<CounterChip
						interactive={false}
						count={formatTokens(tokenTotal(session.tokensTotal))}
						label={texts.live.tokenCount}
					/>
				</li>
				{lost > 0 || filter === 'noSignal' ? (
					<li>
						<CounterChip
							state="noSignal"
							icon={<WarningIcon />}
							count={lost}
							label={texts.live.noSignalCount}
							selected={filter === 'noSignal'}
							onClick={() => toggle('noSignal')}
						/>
					</li>
				) : null}
			</ul>
		</section>
	);
}

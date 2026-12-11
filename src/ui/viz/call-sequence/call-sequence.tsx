import { useId } from 'react';
import { agentLook } from '../../../domain/agent-look';
import { callSequence, type SequenceCall, type SequenceItem } from '../../../domain/call-sequence';
import { callDurationMs, type Session } from '../../../domain/session';
import { callBadge, callerLabel, callTokensLabel, formatTime } from '../../format';
import { AgentAvatar } from '../../kit/agent-avatar/agent-avatar';
import { RepeatIcon } from '../../kit/icons/icons';
import { StateBadge, type BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './call-sequence.module.css';

interface Selection {
	session: Session;
	now: Date;
	selectedId: string | null;
	onSelect: (id: string) => void;
}

function rowsOf(calls: readonly SequenceCall[]): SequenceCall[][] {
	const rows: SequenceCall[][] = [];
	for (const entry of calls) {
		const row: SequenceCall[] | undefined = rows.at(-1);
		if (entry.parallelGroup !== undefined && row?.[0]?.parallelGroup === entry.parallelGroup)
			row.push(entry);
		else rows.push([entry]);
	}
	return rows;
}

function titleOf({ kind, number, time }: SequenceItem): string {
	const names: Record<SequenceItem['kind'], string> = {
		user: texts.live.request(number ?? 0),
		auto: texts.live.autoRequest,
		unknown: texts.live.unknownRequest,
	};
	return `${names[kind]} · ${formatTime(time)}`;
}

function CallItem({
	entry: { call, position, occurrence },
	selection: { session, now, selectedId, onSelect },
}: {
	entry: SequenceCall;
	selection: Selection;
}): React.JSX.Element {
	const badge: { state: BadgeState; label: string } = callBadge(
		call.status,
		callDurationMs(call, now),
	);
	const tokens: string | null = callTokensLabel(call);

	return (
		<button
			type="button"
			aria-pressed={selectedId === call.id}
			data-agent-color={agentLook(call.agentType).color}
			data-call-id={call.id}
			className={styles.call}
			onClick={() => onSelect(call.id)}
		>
			<span className={styles.position}>{position}</span>
			<span className={styles.body}>
				<span className={styles.header}>
					<span className={styles.agent}>
						<AgentAvatar
							agentType={call.agentType}
							size="sm"
							off={call.status === 'no_signal'}
						/>
						<span className={styles.name}>{call.agentType}</span>
					</span>
					<span className={styles.status}>
						<StateBadge state={badge.state} label={badge.label} variant="plain" />
					</span>
				</span>
				{call.description ? (
					<span className={styles.description}>{call.description}</span>
				) : null}
				<span className={styles.detail}>{callerLabel(session, call)}</span>
				{tokens ? <span className={styles.detail}>{tokens}</span> : null}
				<span className={styles.chips}>
					{occurrence > 1 ? (
						<span className={styles.chip}>{texts.live.occurrence(occurrence)}</span>
					) : null}
					{call.callerId ? (
						<span className={styles.chip}>{texts.live.nested}</span>
					) : null}
				</span>
			</span>
		</button>
	);
}

function RequestGroup({
	item,
	selection,
}: {
	item: SequenceItem;
	selection: Selection;
}): React.JSX.Element {
	const titleId: string = useId();

	return (
		<li className={item.kind === 'auto' ? styles.auto : undefined}>
			<h3 id={titleId} className={styles.request}>
				{item.kind === 'auto' ? <RepeatIcon /> : null}
				{titleOf(item)}
			</h3>
			{item.calls.length === 0 ? (
				<p className={styles.empty}>{texts.live.noCallsInRequest}</p>
			) : (
				<ul aria-labelledby={titleId} className={styles.list}>
					{rowsOf(item.calls).map((row: SequenceCall[]) => {
						const [first]: SequenceCall[] = row;
						if (!first) return null;
						return (
							<li key={first.call.id}>
								{first.parallelGroup !== undefined ? (
									<div className={styles.group}>
										<span className={styles.chip}>{texts.live.parallel}</span>
										<ul
											aria-label={texts.live.parallel}
											className={styles.side}
										>
											{row.map((entry: SequenceCall) => (
												<li key={entry.call.id}>
													<CallItem entry={entry} selection={selection} />
												</li>
											))}
										</ul>
									</div>
								) : (
									<CallItem entry={first} selection={selection} />
								)}
							</li>
						);
					})}
				</ul>
			)}
		</li>
	);
}

export function CallSequence({
	ref,
	session,
	now,
	selectedId,
	onSelect,
}: Selection & { ref: React.Ref<HTMLElement> }): React.JSX.Element {
	const titleId: string = useId();
	const items: SequenceItem[] = callSequence(session);
	const selection: Selection = { session, now, selectedId, onSelect };

	return (
		<section ref={ref} tabIndex={-1} aria-labelledby={titleId} className={styles.panel}>
			<h2 id={titleId} className={styles.title}>
				{texts.live.sequence}
			</h2>
			{session.calls.length === 0 ? (
				<p className={styles.empty}>{texts.live.noCalls}</p>
			) : null}
			<ul className={styles.list}>
				{items.map((item: SequenceItem) => (
					<RequestGroup
						key={item.requestId ?? item.time}
						item={item}
						selection={selection}
					/>
				))}
			</ul>
		</section>
	);
}

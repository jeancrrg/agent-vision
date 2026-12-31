import { useId } from 'react';
import { callSequence, type SequenceCall, type SequenceItem } from '../../../domain/call-sequence';
import { callDurationMs, type Session } from '../../../domain/session';
import { agentColors, callBadge, callerName, callTime, callTokensLabel } from '../../format';
import type { AgentColor } from '../../kit/agent-avatar/agent-avatar';
import { SequenceItem as Item } from '../../kit/sequence-item/sequence-item';
import { texts } from '../../texts';
import { RequestHeader } from '../request-header/request-header';
import styles from './call-sequence.module.css';

interface Selection {
	session: Session;
	now: Date;
	selectedId: string | null;
	onSelect: (id: string) => void;
	colors: ReadonlyMap<string, AgentColor | undefined>;
}

function tagsOf({ call, occurrence, parallelGroup }: SequenceCall): string[] {
	const tokens: string | null = callTokensLabel(call);
	return [
		...(parallelGroup !== undefined ? [texts.live.parallel] : []),
		...(occurrence > 1 ? [texts.live.occurrence(occurrence)] : []),
		...(call.callerId ? [texts.live.nested] : []),
		...(tokens ? [tokens] : []),
	];
}

function CallItem({
	entry,
	selection: { session, now, selectedId, onSelect, colors },
}: {
	entry: SequenceCall;
	selection: Selection;
}): React.JSX.Element {
	const { call, position }: SequenceCall = entry;
	const ms: number = callDurationMs(call, now);
	const caller: string = callerName(session, call);

	return (
		<Item
			agentType={call.agentType}
			color={colors.get(call.agentType)}
			position={String(position)}
			name={call.agentType}
			state={callBadge(call.status, ms).state}
			time={callTime(call.status, ms)}
			description={call.description ? `${call.description} · ${caller}` : caller}
			tags={tagsOf(entry)}
			selected={selectedId === call.id}
			data-call-id={call.id}
			onClick={() => onSelect(call.id)}
		/>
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
		<li className={styles.group}>
			<RequestHeader id={titleId} request={item} />
			{item.calls.length === 0 ? (
				<p className={styles.empty}>{texts.live.noCallsInRequest}</p>
			) : (
				<ul aria-labelledby={titleId} className={styles.list}>
					{item.calls.map((entry: SequenceCall) => (
						<li key={entry.call.id}>
							<CallItem entry={entry} selection={selection} />
						</li>
					))}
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
}: Omit<Selection, 'colors'> & { ref: React.Ref<HTMLElement> }): React.JSX.Element {
	const items: SequenceItem[] = callSequence(session);
	const selection: Selection = {
		session,
		now,
		selectedId,
		onSelect,
		colors: agentColors(session),
	};

	return (
		<section ref={ref} tabIndex={-1} aria-label={texts.live.sequence} className={styles.panel}>
			{session.calls.length === 0 ? (
				<p className={styles.empty}>{texts.live.noCalls}</p>
			) : null}
			<ul className={styles.requests}>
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

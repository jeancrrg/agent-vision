import { useId, useState } from 'react';
import { sessionActivity, type Activity } from '../../../domain/session-activity';
import { callDurationMs, type Session } from '../../../domain/session';
import { agentColors, callerLabel, formatClock, formatDuration } from '../../format';
import type { AgentColor } from '../../kit/agent-avatar/agent-avatar';
import { Button } from '../../kit/button/button';
import { FeedItem } from '../../kit/feed-item/feed-item';
import { ChevronDownIcon } from '../../kit/icons/icons';
import { texts } from '../../texts';
import styles from './activity-feed.module.css';

interface ActivityFeedProps {
	session: Session;
	selectedId: string | null;
	onSelect: (id: string) => void;
}

function messageOf(session: Session, { kind, time, call }: Activity): string {
	return kind === 'finished'
		? texts.live.finishedIn(formatDuration(callDurationMs(call, new Date(time))))
		: texts.live.calledWith(callerLabel(session, call), call.description);
}

export function ActivityFeed({
	session,
	selectedId,
	onSelect,
}: ActivityFeedProps): React.JSX.Element {
	const [collapsed, setCollapsed] = useState<boolean>(false);
	const titleId: string = useId();
	const listId: string = useId();
	const entries: Activity[] = sessionActivity(session);
	const colors: ReadonlyMap<string, AgentColor | undefined> = agentColors(session);

	return (
		<section
			aria-label={texts.live.activityFeed}
			className={`${styles.feed} ${collapsed ? styles.collapsed : ''}`}
		>
			<div className={styles.header}>
				<h2 id={titleId} className={styles.title}>
					{texts.live.activity}
				</h2>
				<Button
					variant="ghost"
					size="2xs"
					aria-expanded={!collapsed}
					aria-controls={listId}
					onClick={() => setCollapsed(!collapsed)}
				>
					<span className={collapsed ? styles.flipped : styles.chevron}>
						<ChevronDownIcon />
					</span>
					{collapsed ? texts.live.expand : texts.live.collapse}
				</Button>
			</div>
			<div id={listId} hidden={collapsed}>
				{entries.length === 0 ? (
					<p className={styles.empty}>{texts.live.noActivity}</p>
				) : (
					<ul aria-labelledby={titleId} className={styles.list}>
						{entries.map((entry: Activity) => (
							<li key={`${entry.kind}:${entry.call.id}`}>
								<FeedItem
									agentType={entry.call.agentType}
									color={colors.get(entry.call.agentType)}
									time={formatClock(entry.time)}
									name={entry.call.agentType}
									message={messageOf(session, entry)}
									selected={entry.call.id === selectedId}
									className={styles.item}
									data-call-id={entry.call.id}
									onClick={() => onSelect(entry.call.id)}
								/>
							</li>
						))}
					</ul>
				)}
			</div>
		</section>
	);
}

import type { ComponentPropsWithRef } from 'react';
import { agentColorOf, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import { Tag } from '../tag/tag';
import styles from './sequence-item.module.css';

type SequenceItemProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'name' | 'color'> &
	Omit<AgentIdentity, 'variant'> & {
		position: string;
		name: string;
		state: BadgeState;
		time?: string | undefined;
		description?: string | undefined;
		tags?: readonly string[];
		selected?: boolean;
	};

export function SequenceItem({
	agentType,
	color,
	position,
	name,
	state,
	time,
	description,
	tags = [],
	selected = false,
	type = 'button',
	className = '',
	...props
}: SequenceItemProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-current={selected || undefined}
			className={`${styles.item} ${className}`}
		>
			<span className={styles.position}>{position}</span>{' '}
			<span className={styles.content}>
				<span className={styles.header}>
					<strong
						className={styles.name}
						data-agent-color={agentColorOf(agentType, color)}
					>
						{name}
					</strong>{' '}
					<span className={styles.state}>
						<StateBadge
							state={state}
							variant="mono"
							{...(time ? { label: time } : {})}
						/>
					</span>
				</span>{' '}
				<span className={styles.description} title={description}>
					{description}
				</span>
				<span className={styles.tags}>
					{tags.map((tag: string) => (
						<Tag key={tag}>{tag}</Tag>
					))}
				</span>
			</span>
		</button>
	);
}

import type { ComponentPropsWithRef } from 'react';
import { AgentAvatar, agentColorOf, type AgentIdentity } from '../agent-avatar/agent-avatar';
import styles from './feed-item.module.css';

type FeedItemProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'name' | 'color'> &
	AgentIdentity & {
		time: string;
		name: string;
		message: string;
		selected?: boolean;
	};

export function FeedItem({
	agentType,
	color,
	variant,
	time,
	name,
	message,
	selected = false,
	type = 'button',
	className = '',
	...props
}: FeedItemProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-current={selected || undefined}
			className={`${styles.item} ${className}`}
		>
			<span className={styles.time}>{time}</span>{' '}
			<AgentAvatar agentType={agentType} color={color} variant={variant} size="sm" />
			<strong className={styles.name} data-agent-color={agentColorOf(agentType, color)}>
				{name}
			</strong>{' '}
			<span className={styles.message} title={message}>
				{message}
			</span>
		</button>
	);
}

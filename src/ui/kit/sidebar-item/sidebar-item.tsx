import type { ComponentPropsWithRef } from 'react';
import { AgentAvatar, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import styles from './sidebar-item.module.css';

type SidebarItemProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'name' | 'color'> &
	AgentIdentity & {
		name: string;
		action: string;
		state?: BadgeState | undefined;
		selected?: boolean;
	};

export function SidebarItem({
	agentType,
	color,
	variant,
	name,
	action,
	state,
	selected = false,
	type = 'button',
	className = '',
	...props
}: SidebarItemProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-current={selected || undefined}
			className={`${styles.item} ${className}`}
		>
			<AgentAvatar
				agentType={agentType}
				color={color}
				variant={variant}
				size="md"
				off={state === 'noSignal'}
			/>
			<span className={styles.text}>
				<span className={styles.name}>{name}</span>{' '}
				<span className={styles.action} title={action}>
					{action}
				</span>
			</span>
			{state ? (
				<span className={styles.state}>
					<StateBadge state={state} variant="icon" />
				</span>
			) : null}
		</button>
	);
}

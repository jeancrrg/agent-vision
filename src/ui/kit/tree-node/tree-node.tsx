import type { ComponentPropsWithRef } from 'react';
import { AgentAvatar, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { ChevronDownIcon } from '../icons/icons';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import styles from './tree-node.module.css';

type TreeNodeProps = Omit<
	ComponentPropsWithRef<'button'>,
	'children' | 'name' | 'color' | 'role' | 'aria-level' | 'aria-expanded' | 'aria-selected'
> &
	AgentIdentity & {
		level: number;
		name: string;
		state?: BadgeState | undefined;
		time?: string | undefined;
		description?: string | undefined;
		meta?: string | undefined;
		expanded?: boolean | undefined;
		selected?: boolean;
		onToggle?: (() => void) | undefined;
	};

export function TreeNode({
	agentType,
	color,
	variant,
	level,
	name,
	state,
	time,
	description,
	meta,
	expanded,
	selected = false,
	onToggle,
	type = 'button',
	className = '',
	...props
}: TreeNodeProps): React.JSX.Element {
	const guides: number[] = Array.from(
		{ length: Math.max(0, level - 1) },
		(_: unknown, index: number): number => index,
	);

	return (
		<div role="none" className={styles.row}>
			{guides.map((guide: number) => (
				<span key={guide} aria-hidden="true" className={styles.guide} />
			))}
			<button
				{...props}
				type={type}
				role="treeitem"
				aria-level={level}
				aria-expanded={expanded}
				aria-selected={selected}
				className={`${styles.node} ${className}`}
			>
				<AgentAvatar
					agentType={agentType}
					color={color}
					variant={variant}
					size="sm"
					off={state === 'noSignal'}
				/>
				<span className={styles.text}>
					<span className={styles.name} title={name}>
						{name}
					</span>
					{description ? (
						<>
							{' '}
							<span className={styles.description} title={description}>
								{description}
							</span>
						</>
					) : null}
					{meta ? (
						<>
							{' '}
							<span className={styles.meta}>{meta}</span>
						</>
					) : null}
				</span>{' '}
				{state ? (
					<span className={styles.state}>
						<StateBadge
							state={state}
							variant="mono"
							{...(time ? { label: time } : {})}
						/>
					</span>
				) : null}
			</button>
			{onToggle ? (
				<span
					aria-hidden="true"
					data-tree-toggle=""
					className={`${styles.toggle} ${expanded === false ? styles.closed : ''}`}
					onMouseDown={(event: React.MouseEvent) => event.preventDefault()}
					onClick={onToggle}
				>
					<ChevronDownIcon />
				</span>
			) : null}
		</div>
	);
}

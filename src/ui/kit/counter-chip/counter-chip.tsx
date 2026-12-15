import type { ComponentPropsWithRef, ReactNode } from 'react';
import type { BadgeState } from '../state-badge/state-badge';
import styles from './counter-chip.module.css';

type CounterChipProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-pressed'> & {
	state: BadgeState;
	icon: ReactNode;
	count: number;
	label: string;
	selected?: boolean;
};

export function CounterChip({
	state,
	icon,
	count,
	label,
	selected = false,
	type = 'button',
	className = '',
	...props
}: CounterChipProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-pressed={selected}
			className={`${styles.chip} ${styles[state]} ${className}`}
		>
			{icon}
			<span className={styles.count}>{count}</span>{' '}
			<span className={styles.label}>{label}</span>
		</button>
	);
}

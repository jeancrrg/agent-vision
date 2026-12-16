import type { ComponentPropsWithRef, ReactNode } from 'react';
import type { BadgeState } from '../state-badge/state-badge';
import styles from './counter-chip.module.css';

type CounterChipProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-pressed'> & {
	state?: BadgeState | undefined;
	icon?: ReactNode;
	count: number | string;
	label: string;
	selected?: boolean;
	interactive?: boolean;
};

export function CounterChip({
	state,
	icon,
	count,
	label,
	selected = false,
	interactive = true,
	type = 'button',
	className = '',
	...props
}: CounterChipProps): React.JSX.Element {
	const classes: string = `${styles.chip} ${state ? styles[state] : styles.neutral} ${className}`;
	const content: React.JSX.Element = (
		<>
			{icon}
			<span className={styles.count}>{count}</span>{' '}
			<span className={styles.label}>{label}</span>
		</>
	);

	if (!interactive) return <span className={`${classes} ${styles.still}`}>{content}</span>;

	return (
		<button {...props} type={type} aria-pressed={selected} className={classes}>
			{content}
		</button>
	);
}

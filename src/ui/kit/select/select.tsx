import type { ComponentPropsWithRef } from 'react';
import { texts } from '../../texts';
import { ChevronDownIcon } from '../icons/icons';
import styles from './select.module.css';

type SelectProps = Omit<
	ComponentPropsWithRef<'button'>,
	'children' | 'value' | 'aria-label' | 'aria-haspopup' | 'aria-expanded'
> & {
	label: string;
	value: string;
	open?: boolean;
};

export function Select({
	label,
	value,
	open = false,
	type = 'button',
	className = '',
	...props
}: SelectProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-haspopup="listbox"
			aria-expanded={open}
			aria-label={texts.kit.selectLabel(label, value)}
			className={`${styles.select} ${className}`}
		>
			<span className={styles.label}>{label}</span>
			<span className={styles.value}>{value}</span>
			<ChevronDownIcon />
		</button>
	);
}

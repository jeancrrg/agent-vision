import type { ComponentPropsWithRef, ReactNode } from 'react';
import styles from './icon-button.module.css';

type IconButtonProps = Omit<
	ComponentPropsWithRef<'button'>,
	'children' | 'aria-label' | 'title'
> & {
	label: string;
	children: ReactNode;
	variant?: 'secondary' | 'ghost';
	size?: 'xs' | 'sm' | 'md';
};

const sizeClasses: Readonly<Record<NonNullable<IconButtonProps['size']>, string>> = {
	xs: styles.size28 ?? '',
	sm: styles.size32 ?? '',
	md: styles.size36 ?? '',
};

export function IconButton({
	label,
	variant = 'secondary',
	size = 'md',
	type = 'button',
	className = '',
	...props
}: IconButtonProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			aria-label={label}
			title={label}
			className={`${styles.button} ${styles[variant]} ${sizeClasses[size]} ${className}`}
		/>
	);
}

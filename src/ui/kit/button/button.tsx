import type { ComponentPropsWithRef } from 'react';
import styles from './button.module.css';

type ButtonProps = ComponentPropsWithRef<'button'> & {
	variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
	size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
};

const sizeClasses: Readonly<Record<NonNullable<ButtonProps['size']>, string>> = {
	'2xs': styles.size26 ?? '',
	xs: styles.size30 ?? '',
	sm: styles.size32 ?? '',
	md: styles.size36 ?? '',
	lg: styles.size44 ?? '',
	xl: styles.size48 ?? '',
};

export function Button({
	variant = 'secondary',
	size = 'md',
	type = 'button',
	className = '',
	...props
}: ButtonProps): React.JSX.Element {
	return (
		<button
			{...props}
			type={type}
			className={`${styles.button} ${styles[variant]} ${sizeClasses[size]} ${className}`}
		/>
	);
}

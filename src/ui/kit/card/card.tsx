import type { ComponentPropsWithRef } from 'react';
import styles from './card.module.css';

type CardProps = ComponentPropsWithRef<'article'> & { highlight?: 'accent' | 'gold' };

export function Card({ highlight, className = '', ...props }: CardProps): React.JSX.Element {
	return (
		<article
			{...props}
			className={`${styles.card} ${highlight ? styles[highlight] : ''} ${className}`}
		/>
	);
}

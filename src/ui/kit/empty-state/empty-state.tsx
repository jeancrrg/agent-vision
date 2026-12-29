import { useId, type ReactNode } from 'react';
import { Button } from '../button/button';
import styles from './empty-state.module.css';

interface EmptyStateAction {
	label: string;
	onClick: () => void;
	disabled?: boolean;
}

interface EmptyStateProps {
	art: ReactNode;
	title: string;
	text: ReactNode;
	action: EmptyStateAction;
	size?: 'default' | 'cell';
}

export function EmptyState({
	art,
	title,
	text,
	action,
	size = 'default',
}: EmptyStateProps): React.JSX.Element {
	const titleId: string = useId();
	return (
		<section aria-labelledby={titleId} className={`${styles.empty} ${styles[size]}`}>
			{art}
			<h2 id={titleId} className={styles.title}>
				{title}
			</h2>
			<p className={styles.text}>{text}</p>
			<Button variant="primary" disabled={action.disabled ?? false} onClick={action.onClick}>
				{action.label}
			</Button>
		</section>
	);
}

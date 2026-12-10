import { useEffect, type ReactNode } from 'react';
import { texts } from '../../texts';
import styles from './screen.module.css';

export function Screen({
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
}): React.JSX.Element {
	useEffect(() => {
		document.title = texts.app.title(title);
	}, [title]);

	return (
		<div className={styles.screen}>
			<h1>{title}</h1>
			{children}
		</div>
	);
}

export function EmptyScreen({ title }: { title: string }): React.JSX.Element {
	return (
		<Screen title={title}>
			<p className={styles.muted}>{texts.screens.empty}</p>
		</Screen>
	);
}

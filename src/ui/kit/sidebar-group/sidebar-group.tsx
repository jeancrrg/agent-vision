import { useId, type ReactNode } from 'react';
import styles from './sidebar-group.module.css';

export function SidebarGroup({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}): React.JSX.Element {
	const labelId: string = useId();
	return (
		<div role="group" aria-labelledby={labelId} className={styles.group}>
			<div id={labelId} className={styles.label}>
				{label}
			</div>
			{children}
		</div>
	);
}

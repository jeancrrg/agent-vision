import type { ReactNode } from 'react';
import styles from './tag.module.css';

export function Tag({ children }: { children: ReactNode }): React.JSX.Element {
	return <span className={styles.tag}>{children}</span>;
}

import { texts } from '../../texts';
import styles from './diff-view.module.css';

export interface DiffLine {
	kind: 'context' | 'added' | 'removed';
	text: string;
}

const signs: Record<DiffLine['kind'], string> = { context: '', added: '+', removed: '-' };

export function DiffView({
	label,
	lines,
}: {
	label: string;
	lines: DiffLine[];
}): React.JSX.Element {
	const count = (kind: DiffLine['kind']): number =>
		lines.filter((line: DiffLine) => line.kind === kind).length;

	return (
		<div className={styles.diff}>
			<p className={styles.summary}>{texts.diff.summary(count('added'), count('removed'))}</p>
			<div role="region" aria-label={label} tabIndex={0} className={styles.scroll}>
				<ol className={styles.lines}>
					{lines.map(({ kind, text }: DiffLine, index: number) => (
						<li key={index} className={styles[kind]}>
							<span className={styles.sign}>{signs[kind]}</span>
							{kind === 'context' ? null : (
								<span className={styles.hidden}>{`${texts.diff[kind]} `}</span>
							)}
							<span>{text}</span>
						</li>
					))}
				</ol>
			</div>
		</div>
	);
}

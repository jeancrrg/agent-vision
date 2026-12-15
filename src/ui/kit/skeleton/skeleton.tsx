import { texts } from '../../texts';
import styles from './skeleton.module.css';

type SkeletonShape = 'text' | 'avatar-lines' | 'control' | 'card' | 'chips';

const blocks: Readonly<Record<SkeletonShape, readonly string[]>> = {
	text: [styles.textLong ?? '', styles.textShort ?? '', styles.textMedium ?? ''],
	'avatar-lines': [styles.avatar ?? '', styles.title ?? '', styles.subtitle ?? ''],
	control: [styles.control ?? ''],
	card: [styles.card ?? ''],
	chips: [styles.chipShort ?? '', styles.chipLong ?? ''],
};

const layouts: Readonly<Record<SkeletonShape, string>> = {
	text: styles.column ?? '',
	'avatar-lines': styles.grid ?? '',
	control: styles.column ?? '',
	card: styles.column ?? '',
	chips: styles.row ?? '',
};

export function Skeleton({
	shape,
	label = texts.kit.loading,
}: {
	shape: SkeletonShape;
	label?: string;
}): React.JSX.Element {
	return (
		<div role="status" aria-label={label} className={`${styles.skeleton} ${layouts[shape]}`}>
			{blocks[shape].map((block: string) => (
				<span key={block} aria-hidden="true" className={`${styles.block} ${block}`} />
			))}
		</div>
	);
}

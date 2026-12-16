import type { SequenceItem } from '../../../domain/call-sequence';
import { requestTitle } from '../../format';
import { RepeatIcon } from '../../kit/icons/icons';
import { Tag } from '../../kit/tag/tag';
import { texts } from '../../texts';
import styles from './request-header.module.css';

export function RequestHeader({
	id,
	request,
}: {
	id: string;
	request: SequenceItem;
}): React.JSX.Element {
	return (
		<div className={`${styles.header} ${request.kind === 'auto' ? styles.auto : ''}`}>
			<h3 id={id} className={styles.title}>
				{request.kind === 'auto' ? <RepeatIcon /> : null}
				{requestTitle(request)}
			</h3>
			<Tag>{`${request.calls.length} ${texts.live.callCount(request.calls.length)}`}</Tag>
		</div>
	);
}

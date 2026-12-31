import { Button } from '../../kit/button/button';
import type { RootRefusalNotice } from '../../state/use-root-picker';
import { texts } from '../../texts';
import styles from './refusal-alert.module.css';

export function RefusalAlert({
	refusal,
}: {
	refusal: RootRefusalNotice | null;
}): React.JSX.Element | null {
	if (!refusal) return null;

	return (
		<div className={styles.refusal}>
			<p role="alert">{refusal.text}</p>
			<Button onClick={refusal.retry}>{texts.setup.chooseOther}</Button>
		</div>
	);
}

import { useState } from 'react';
import closedOffice from '../../assets/closed-office.svg';
import { texts } from '../../texts';
import { Button } from '../../kit/button/button';
import { CopyIcon } from '../../kit/icons/icons';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { Brand } from '../../shell/brand/brand';
import { useDocumentTitle } from '../../state/use-document-title';
import styles from './unsupported-browser.module.css';

export function UnsupportedBrowser(): React.JSX.Element {
	const [feedback, setFeedback] = useState('');
	const canCopy: boolean = typeof navigator.clipboard?.writeText === 'function';

	useDocumentTitle(texts.unsupported.badge);

	function copyAddress(): void {
		navigator.clipboard.writeText(window.location.href).then(
			() => setFeedback(texts.unsupported.copied),
			() => setFeedback(texts.unsupported.copyFailed),
		);
	}

	return (
		<>
			<header className={styles.header}>
				<Brand />
			</header>
			<main className={styles.content}>
				<img
					src={closedOffice}
					alt={texts.unsupported.illustration}
					className={styles.illustration}
				/>
				<StateBadge state="noSignal" label={texts.unsupported.badge} />
				<h1>{texts.unsupported.title}</h1>
				<p className={styles.explanation}>{texts.unsupported.explanation}</p>
				{canCopy ? (
					<>
						<Button variant="primary" size="lg" onClick={copyAddress}>
							<CopyIcon />
							{texts.unsupported.copyAddress}
						</Button>
						<p role="status">{feedback}</p>
					</>
				) : null}
			</main>
		</>
	);
}

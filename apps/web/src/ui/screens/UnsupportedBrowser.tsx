import { useEffect, useState } from 'react';
import closedOffice from '../assets/closed-office.svg';
import { texts } from '../i18n';
import { Button } from '../kit/Button';
import { CopyIcon } from '../kit/icons';
import { StateBadge } from '../kit/StateBadge';
import { Brand } from '../shell/Brand';
import shell from '../shell/Shell.module.css';
import styles from './UnsupportedBrowser.module.css';

/** US-04: sem rotas nem navegação, para não oferecer nada que não funcione. */
export function UnsupportedBrowser() {
  const [feedback, setFeedback] = useState('');
  const canCopy = typeof navigator.clipboard?.writeText === 'function';

  useEffect(() => {
    document.title = texts.app.title(texts.unsupported.badge);
  }, []);

  function copyAddress() {
    navigator.clipboard.writeText(window.location.href).then(
      () => setFeedback(texts.unsupported.copied),
      () => setFeedback(texts.unsupported.copyFailed),
    );
  }

  return (
    <>
      <header className={shell.header}>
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

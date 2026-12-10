import { useEffect, type ReactNode } from 'react';
import { texts } from '../i18n';
import styles from './Screen.module.css';

export function Screen({ title, children }: { title: string; children?: ReactNode }) {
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

/** Tela do shell ainda sem conteúdo; cada história preenche a sua. */
export function EmptyScreen({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <p className={styles.muted}>{texts.screens.empty}</p>
    </Screen>
  );
}

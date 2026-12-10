import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { texts } from '../i18n';
import { Button, IconButton } from '../kit/Button';
import { MoonIcon, SunIcon } from '../kit/icons';
import { useUiStore } from '../state/ui-store';
import { Brand } from './Brand';
import styles from './Shell.module.css';

const sections = [
  { path: 'ao-vivo', label: texts.nav.live },
  { path: 'time', label: texts.nav.team },
  { path: 'historico', label: texts.nav.history },
  { path: 'resumo', label: texts.nav.summary },
  { path: 'monitoramento', label: texts.nav.monitoring },
];

function ProjectNav({ projectId }: { projectId: string }) {
  const { pathname } = useLocation();
  // o detalhe da sessão pertence ao Histórico
  const inSession = useMatch('/p/:id/sessao/:sid') !== null;
  const base = `/p/${encodeURIComponent(projectId)}`;

  return (
    <nav aria-label={texts.app.sections} className={styles.nav}>
      <ul>
        {sections.map(({ path, label }) => {
          const current = pathname.endsWith(`/${path}`) || (inSession && path === 'historico');
          return (
            <li key={path}>
              <Link to={`${base}/${path}`} aria-current={current ? 'page' : undefined}>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Layout() {
  const { id } = useParams();
  const { pathname } = useLocation();
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const main = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  // numa SPA a troca de tela não move o foco sozinha (RNF20)
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    main.current?.focus();
  }, [pathname]);

  return (
    <>
      {/* botão, não link: um href="#..." trocaria a rota em modo hash */}
      <Button className={styles.skip} onClick={() => main.current?.focus()}>
        {texts.app.skipToContent}
      </Button>
      <header className={styles.header}>
        <Link to="/" className={styles.home}>
          <Brand />
        </Link>
        {id ? <ProjectNav projectId={id} /> : null}
        <IconButton
          label={theme === 'dark' ? texts.app.useLightTheme : texts.app.useDarkTheme}
          onClick={toggleTheme}
          className={styles.themeToggle}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </IconButton>
      </header>
      <main ref={main} tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}

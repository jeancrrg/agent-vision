import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { texts } from '../../texts';
import { Button } from '../../kit/button/button';
import { IconButton } from '../../kit/icon-button/icon-button';
import { MoonIcon, SunIcon } from '../../kit/icons/icons';
import { type Theme, type UiState, useUiStore } from '../../state/ui-store';
import { Brand } from '../brand/brand';
import styles from './layout.module.css';

interface Section {
	path: string;
	label: string;
}

const sections: Section[] = [
	{ path: 'ao-vivo', label: texts.nav.live },
	{ path: 'time', label: texts.nav.team },
	{ path: 'historico', label: texts.nav.history },
	{ path: 'resumo', label: texts.nav.summary },
	{ path: 'monitoramento', label: texts.nav.monitoring },
];

function ProjectNav({ projectId }: { projectId: string }): React.JSX.Element {
	const { pathname } = useLocation();
	const inSession: boolean = useMatch('/p/:id/sessao/:sid') !== null;
	const base: string = `/p/${encodeURIComponent(projectId)}`;

	return (
		<nav aria-label={texts.app.sections} className={styles.nav}>
			<ul>
				{sections.map(({ path, label }: Section) => {
					const current: boolean =
						pathname.endsWith(`/${path}`) || (inSession && path === 'historico');
					return (
						<li key={path}>
							<Link
								to={`${base}/${path}`}
								aria-current={current ? 'page' : undefined}
							>
								{label}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}

export function Layout(): React.JSX.Element {
	const { id } = useParams();
	const { pathname } = useLocation();
	const theme: Theme = useUiStore((state: UiState) => state.theme);
	const toggleTheme: () => void = useUiStore((state: UiState) => state.toggleTheme);
	const main: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const previousPath: React.RefObject<string> = useRef(pathname);

	useEffect(() => {
		if (previousPath.current === pathname) return;
		previousPath.current = pathname;
		main.current?.focus();
	}, [pathname]);

	return (
		<>
			<Button className={styles.skip} onClick={() => main.current?.focus()}>
				{texts.app.skipToContent}
			</Button>
			<header className={styles.header}>
				<Link to="/" className={styles.home}>
					<Brand />
				</Link>
				{id ? <ProjectNav projectId={id} /> : null}
				<IconButton
					size="sm"
					variant={pathname === '/' ? 'ghost' : 'secondary'}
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

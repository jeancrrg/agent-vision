import { useEffect, useState } from 'react';
import { createHashRouter, RouterProvider } from 'react-router';
import type { OpenedProject, ProjectCatalog } from '../../../application/project-catalog';
import { UnsupportedBrowser } from '../../screens/unsupported-browser/unsupported-browser';
import { ProjectsContext } from '../../state/projects-context';
import { SetupProvider } from '../../state/setup-provider';
import { type Theme, type UiState, useUiStore } from '../../state/ui-store';
import { routes } from '../routes';

function Router(): React.JSX.Element {
	const [router] = useState(() => createHashRouter(routes));
	return <RouterProvider router={router} />;
}

interface AppProps {
	supported: boolean;
	catalog?: ProjectCatalog;
	demo?: OpenedProject;
}

export function App({ supported, catalog, demo }: AppProps): React.JSX.Element {
	const theme: Theme = useUiStore((state: UiState) => state.theme);

	useEffect(() => {
		document.documentElement.dataset.theme = theme;
	}, [theme]);

	if (!supported) return <UnsupportedBrowser />;

	return (
		<ProjectsContext value={{ catalog, demo }}>
			<SetupProvider>
				<Router />
			</SetupProvider>
		</ProjectsContext>
	);
}

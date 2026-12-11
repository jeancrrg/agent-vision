import { useEffect, useState } from 'react';
import { createHashRouter, RouterProvider } from 'react-router';
import type { ProjectSummary } from '../../../application/describe-project';
import type { MonitoringInstaller } from '../../../application/install/types';
import { UnsupportedBrowser } from '../../screens/unsupported-browser/unsupported-browser';
import { DemoInstallerContext, DemoProjectContext } from '../../state/demo-context';
import { type Theme, type UiState, useUiStore } from '../../state/ui-store';
import { routes } from '../routes';

function Router(): React.JSX.Element {
	const [router] = useState(() => createHashRouter(routes));
	return <RouterProvider router={router} />;
}

interface AppProps {
	supported: boolean;
	demoProject?: ProjectSummary;
	demoInstaller?: MonitoringInstaller;
}

export function App({ supported, demoProject, demoInstaller }: AppProps): React.JSX.Element {
	const theme: Theme = useUiStore((state: UiState) => state.theme);

	useEffect(() => {
		document.documentElement.dataset.theme = theme;
	}, [theme]);

	if (!supported) return <UnsupportedBrowser />;

	return (
		<DemoProjectContext value={demoProject}>
			<DemoInstallerContext value={demoInstaller}>
				<Router />
			</DemoInstallerContext>
		</DemoProjectContext>
	);
}

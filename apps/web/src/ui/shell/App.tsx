import { useEffect, useState } from 'react';
import { createHashRouter, RouterProvider } from 'react-router';
import type { ProjectSummary } from '../../application/describe-project';
import { UnsupportedBrowser } from '../screens/UnsupportedBrowser';
import { DemoProjectContext } from '../state/demo-context';
import { useUiStore } from '../state/ui-store';
import { routes } from './routes';

function Router() {
  const [router] = useState(() => createHashRouter(routes));
  return <RouterProvider router={router} />;
}

interface AppProps {
  supported: boolean;
  demoProject?: ProjectSummary;
}

export function App({ supported, demoProject }: AppProps) {
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (!supported) return <UnsupportedBrowser />;

  return (
    <DemoProjectContext value={demoProject}>
      <Router />
    </DemoProjectContext>
  );
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createDemoProjectFolder } from './adapters/fs-memory/demo-project';
import { describeProject } from './application/describe-project';
import { App } from './ui/shell/App';
import { hasDirectoryPicker, isDemoMode } from './ui/support';
import './ui/tokens';

const container = document.getElementById('root');
if (!container) throw new Error('Elemento #root não encontrado');

const demoProject = isDemoMode(window.location.search)
  ? await describeProject(createDemoProjectFolder())
  : undefined;

createRoot(container).render(
  <StrictMode>
    <App supported={hasDirectoryPicker(window)} demoProject={demoProject} />
  </StrictMode>,
);

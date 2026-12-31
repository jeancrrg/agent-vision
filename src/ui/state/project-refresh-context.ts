import { createContext } from 'react';

export const ProjectReopenContext: React.Context<() => void> = createContext<() => void>(
	(): void => undefined,
);

export const ProjectRefreshContext: React.Context<() => void> = createContext<() => void>(
	(): void => undefined,
);

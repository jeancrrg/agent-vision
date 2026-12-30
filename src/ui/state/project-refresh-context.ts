import { createContext } from 'react';

export const ProjectRefreshContext: React.Context<() => void> = createContext<() => void>(
	(): void => undefined,
);

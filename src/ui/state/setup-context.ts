import { createContext } from 'react';
import type { ProjectSetup } from '../../application/project-catalog';

export type SetupMode = 'install' | 'remove';

export interface PendingSetup {
	setup: ProjectSetup;
	mode: SetupMode;
	origin: string;
}

export interface SetupValue {
	pending: PendingSetup | null;
	begin: (pending: PendingSetup) => void;
	end: (pending: PendingSetup) => void;
}

export const SETUP_PATH: string = '/configurar';

export const SetupContext: React.Context<SetupValue> = createContext<SetupValue>({
	pending: null,
	begin: (): void => undefined,
	end: (): void => undefined,
});

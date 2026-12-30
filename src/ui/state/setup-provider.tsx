import { useCallback, useState, type ReactNode } from 'react';
import { SetupContext, type PendingSetup } from './setup-context';

export function SetupProvider({ children }: { children: ReactNode }): React.JSX.Element {
	const [pending, setPending] = useState<PendingSetup | null>(null);
	const end: (ended: PendingSetup) => void = useCallback((ended: PendingSetup): void => {
		setPending((current: PendingSetup | null) => (current === ended ? null : current));
	}, []);

	return <SetupContext value={{ pending, begin: setPending, end }}>{children}</SetupContext>;
}

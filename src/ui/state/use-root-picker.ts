import { useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { PickRootResult, SetupProject } from '../../application/project-catalog';
import { inMode, refusalText } from '../setup-copy';
import { texts } from '../texts';
import { ProjectsContext } from './projects-context';
import { SETUP_PATH, SetupContext, type SetupMode } from './setup-context';

export interface RootRefusalNotice {
	text: string;
	retry: () => void;
}

export interface RootPicker {
	refusal: RootRefusalNotice | null;
	pick: (target: SetupProject | null, mode: SetupMode) => void;
}

export function useRootPicker(): RootPicker {
	const { catalog } = useContext(ProjectsContext);
	const { begin } = useContext(SetupContext);
	const { pathname } = useLocation();
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const [refusal, setRefusal] = useState<RootRefusalNotice | null>(null);
	const busy: React.RefObject<boolean> = useRef(false);
	const mounted: React.RefObject<boolean> = useRef(false);

	useEffect(() => {
		mounted.current = true;
		return (): void => {
			mounted.current = false;
		};
	}, []);

	async function run(target: SetupProject | null, mode: SetupMode): Promise<void> {
		if (!catalog || busy.current) return;
		busy.current = true;
		setRefusal(null);
		const retry = (): void => void run(target, mode);
		try {
			const result: PickRootResult = await catalog.pickRoot(target);
			if (result.status === 'selected') {
				if (!mounted.current) result.setup.release();
				else {
					begin({ setup: result.setup, mode, origin: pathname });
					await navigate(SETUP_PATH);
				}
			} else if (result.status !== 'cancelled') {
				setRefusal({ text: inMode(refusalText(result, target), mode), retry });
			}
		} catch {
			setRefusal({ text: inMode(texts.setup.checkFailed, mode), retry });
		}
		busy.current = false;
	}

	return {
		refusal,
		pick: (target: SetupProject | null, mode: SetupMode): void => void run(target, mode),
	};
}

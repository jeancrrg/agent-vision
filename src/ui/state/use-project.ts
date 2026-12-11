import { useContext, useEffect, useState } from 'react';
import type { OpenResult } from '../../application/project-catalog';
import { ProjectsContext } from './projects-context';

export type ProjectView = { status: 'loading' } | { status: 'error' } | OpenResult;

interface Loaded {
	id: string;
	attempt: number;
	view: ProjectView;
}

export function useProject(id: string, attempt: number = 0): ProjectView {
	const { catalog, demo } = useContext(ProjectsContext);
	const [loaded, setLoaded] = useState<Loaded | null>(null);

	useEffect(() => {
		if (demo || !catalog) return;
		let active: boolean = true;
		const settle = (view: ProjectView): void => {
			if (active) setLoaded({ id, attempt, view });
		};
		catalog.open(id).then(settle, () => settle({ status: 'error' }));
		return () => {
			active = false;
		};
	}, [catalog, demo, id, attempt]);

	if (demo?.id === id) return { status: 'ready', project: demo };
	if (!catalog) return { status: 'not_found' };
	return loaded?.id === id && loaded.attempt === attempt ? loaded.view : { status: 'loading' };
}

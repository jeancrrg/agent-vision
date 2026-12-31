import { useEffect } from 'react';
import { texts } from '../texts';

export function useDocumentTitle(screen: string): void {
	useEffect(() => {
		document.title = texts.app.title(screen);
	}, [screen]);
}

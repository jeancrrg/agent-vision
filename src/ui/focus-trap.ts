const FOCUSABLE: string = [
	'a[href]',
	'button:not(:disabled)',
	'input:not(:disabled)',
	'select:not(:disabled)',
	'textarea:not(:disabled)',
	'[tabindex]',
]
	.map((selector: string): string => `${selector}:not([tabindex="-1"])`)
	.join(',');

interface TabKey {
	key: string;
	shiftKey: boolean;
	preventDefault: () => void;
}

export function trapTab(container: HTMLElement, event: TabKey): void {
	if (event.key !== 'Tab') return;
	const focusable: HTMLElement[] = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
	const first: HTMLElement | undefined = focusable[0];
	const last: HTMLElement | undefined = focusable.at(-1);
	if (!first || !last) {
		event.preventDefault();
		return;
	}
	const current: number = focusable.findIndex(
		(element: HTMLElement): boolean => element === document.activeElement,
	);
	if (event.shiftKey && current <= 0) {
		event.preventDefault();
		last.focus();
	} else if (!event.shiftKey && (current === -1 || current === focusable.length - 1)) {
		event.preventDefault();
		first.focus();
	}
}

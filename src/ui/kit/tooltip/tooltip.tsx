import { useEffect, useId, useState, type ReactNode } from 'react';
import styles from './tooltip.module.css';

interface TooltipTriggerProps {
	'aria-describedby': string | undefined;
}

interface TooltipProps {
	label: string;
	disabled?: boolean;
	children: (trigger: TooltipTriggerProps) => ReactNode;
}

export function Tooltip({ label, disabled = false, children }: TooltipProps): React.JSX.Element {
	const id: string = useId();
	const [hovered, setHovered] = useState<boolean>(false);
	const [focused, setFocused] = useState<boolean>(false);
	const [dismissed, setDismissed] = useState<boolean>(false);
	const open: boolean = (hovered || focused) && !dismissed && !disabled;

	useEffect(() => {
		if (!open) return;
		function onKeyDown(event: KeyboardEvent): void {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			setDismissed(true);
		}
		document.addEventListener('keydown', onKeyDown, true);
		return (): void => document.removeEventListener('keydown', onKeyDown, true);
	}, [open]);

	return (
		<span
			className={styles.anchor}
			onPointerEnter={() => {
				setHovered(true);
				setDismissed(false);
			}}
			onPointerLeave={() => setHovered(false)}
			onFocus={() => {
				setFocused(true);
				setDismissed(false);
			}}
			onBlur={() => setFocused(false)}
		>
			{children({ 'aria-describedby': open ? id : undefined })}
			{open ? (
				<span id={id} role="tooltip" className={styles.tooltip}>
					{label}
				</span>
			) : null}
		</span>
	);
}

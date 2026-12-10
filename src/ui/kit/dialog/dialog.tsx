import { useEffect, useId, useRef, type ReactNode } from 'react';
import { texts } from '../../texts';
import { IconButton } from '../button/button';
import styles from './dialog.module.css';
import { CloseIcon } from '../icons/icons';

interface DialogProps {
	open: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
	actions?: ReactNode;
}

export function Dialog({
	open,
	title,
	onClose,
	children,
	actions,
}: DialogProps): React.JSX.Element {
	const ref: React.RefObject<HTMLDialogElement | null> = useRef<HTMLDialogElement>(null);
	const titleId: string = useId();

	useEffect(() => {
		const dialog: HTMLDialogElement | null = ref.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	}, [open]);

	return (
		<dialog
			ref={ref}
			className={styles.dialog}
			aria-labelledby={titleId}
			onCancel={(event: React.SyntheticEvent<HTMLDialogElement, Event>) => {
				event.preventDefault();
				onClose();
			}}
			onClose={() => {
				if (open) onClose();
			}}
		>
			<div className={styles.header}>
				<h2 id={titleId}>{title}</h2>
				<IconButton label={texts.dialog.close} variant="ghost" onClick={onClose}>
					<CloseIcon />
				</IconButton>
			</div>
			<div>{children}</div>
			{actions ? <div className={styles.actions}>{actions}</div> : null}
		</dialog>
	);
}

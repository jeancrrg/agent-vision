import { useEffect, useId, useRef, type ReactNode } from 'react';
import { trapTab } from '../../focus-trap';
import { texts } from '../../texts';
import { IconButton } from '../icon-button/icon-button';
import styles from './dialog.module.css';
import { CloseIcon } from '../icons/icons';

interface DialogProps {
	open: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
	actions?: ReactNode;
	role?: 'dialog' | 'alertdialog';
}

export function Dialog({
	open,
	title,
	onClose,
	children,
	actions,
	role = 'dialog',
}: DialogProps): React.JSX.Element {
	const ref: React.RefObject<HTMLDialogElement | null> = useRef<HTMLDialogElement>(null);
	const titleId: string = useId();
	const contentId: string = useId();

	useEffect(() => {
		const dialog: HTMLDialogElement | null = ref.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	}, [open]);

	return (
		<dialog
			ref={ref}
			role={role}
			className={styles.dialog}
			aria-labelledby={titleId}
			aria-describedby={role === 'alertdialog' ? contentId : undefined}
			onKeyDown={(event: React.KeyboardEvent<HTMLDialogElement>) =>
				trapTab(event.currentTarget, event)
			}
			onCancel={(event: React.SyntheticEvent<HTMLDialogElement, Event>) => {
				event.preventDefault();
				onClose();
			}}
			onClose={() => {
				if (open) onClose();
			}}
		>
			<div className={styles.header}>
				<h2 id={titleId} className={styles.title}>
					{title}
				</h2>
				<IconButton label={texts.dialog.close} variant="ghost" size="sm" onClick={onClose}>
					<CloseIcon />
				</IconButton>
			</div>
			<div id={contentId} className={styles.content}>
				{children}
			</div>
			{actions ? <div className={styles.actions}>{actions}</div> : null}
		</dialog>
	);
}

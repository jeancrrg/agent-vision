import { useEffect, useRef, useState, type RefObject } from 'react';
import { texts } from '../../texts';
import { AgentAvatar, agentColorOf, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { IconButton } from '../icon-button/icon-button';
import { CloseIcon } from '../icons/icons';
import styles from './toast.module.css';

const DURATION_MS: number = 5000;

type ToastProps = AgentIdentity & {
	name: string;
	reason: string;
	silent?: boolean;
	onDismiss: () => void;
};

export function Toast({
	agentType,
	color,
	variant,
	name,
	reason,
	silent = false,
	onDismiss,
}: ToastProps): React.JSX.Element {
	const [hovered, setHovered] = useState<boolean>(false);
	const [focused, setFocused] = useState<boolean>(false);
	const remaining: RefObject<number> = useRef<number>(DURATION_MS);
	const dismiss: RefObject<() => void> = useRef<() => void>(onDismiss);
	const paused: boolean = hovered || focused;

	useEffect(() => {
		dismiss.current = onDismiss;
	}, [onDismiss]);

	useEffect(() => {
		if (paused) return;
		const startedAt: number = Date.now();
		const timer: number = window.setTimeout(() => dismiss.current(), remaining.current);
		return (): void => {
			window.clearTimeout(timer);
			remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt));
		};
	}, [paused]);

	return (
		<div
			role="status"
			aria-live={silent ? 'off' : undefined}
			className={styles.toast}
			onPointerEnter={() => setHovered(true)}
			onPointerLeave={() => setHovered(false)}
			onFocus={() => setFocused(true)}
			onBlur={(event: React.FocusEvent<HTMLDivElement>) => {
				const next: EventTarget | null = event.relatedTarget;
				if (!(next instanceof Node) || !event.currentTarget.contains(next))
					setFocused(false);
			}}
		>
			<AgentAvatar agentType={agentType} color={color} variant={variant} size="md" />
			<div className={styles.body}>
				<div className={styles.title}>
					<span className={styles.ding}>{texts.kit.toastDing}</span>{' '}
					<span className={styles.name} data-agent-color={agentColorOf(agentType, color)}>
						{name}
					</span>
				</div>
				<span className={styles.reason} title={reason}>
					{reason}
				</span>
			</div>
			<IconButton size="xs" label={texts.kit.toastDismiss} onClick={onDismiss}>
				<CloseIcon />
			</IconButton>
		</div>
	);
}

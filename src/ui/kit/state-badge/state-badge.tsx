import { texts } from '../../texts';
import { CheckIcon, DashedCircleIcon, PauseIcon, PlayIcon, WarningIcon } from '../icons/icons';
import styles from './state-badge.module.css';

export type BadgeState = keyof typeof texts.states;

type BadgeIcon = () => React.JSX.Element;

const icons: Record<BadgeState, BadgeIcon> = {
	active: PlayIcon,
	done: CheckIcon,
	noSignal: WarningIcon,
	idle: PauseIcon,
	neverCalled: DashedCircleIcon,
};

export function StateBadge({
	state,
	label,
	variant = 'pill',
}: {
	state: BadgeState;
	label?: string;
	variant?: 'pill' | 'plain' | 'icon';
}): React.JSX.Element {
	const Icon: BadgeIcon = icons[state];
	const text: string = label ?? texts.states[state];
	return (
		<span
			className={`${styles.badge} ${styles[state]} ${variant === 'pill' ? '' : styles.plain}`}
			title={variant === 'icon' ? text : undefined}
		>
			<Icon />
			<span className={variant === 'icon' ? styles.hidden : undefined}>{text}</span>
		</span>
	);
}

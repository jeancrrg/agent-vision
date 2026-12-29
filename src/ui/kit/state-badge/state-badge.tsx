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
	variant?: 'pill' | 'plain' | 'icon' | 'mono';
}): React.JSX.Element {
	const Icon: BadgeIcon = icons[state];
	const stateText: string = texts.states[state];
	const text: string = label ?? stateText;
	return (
		<span
			className={`${styles.badge} ${styles[state]} ${variant === 'pill' ? '' : styles.plain} ${variant === 'mono' ? styles.mono : ''}`}
			title={variant === 'icon' ? text : variant === 'mono' ? stateText : undefined}
		>
			<Icon />
			{variant === 'mono' && text !== stateText ? (
				<span className={styles.hidden}>{stateText} </span>
			) : null}
			<span className={variant === 'icon' ? styles.hidden : undefined}>{text}</span>
		</span>
	);
}

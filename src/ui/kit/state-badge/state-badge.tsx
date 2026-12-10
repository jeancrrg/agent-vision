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
}: {
	state: BadgeState;
	label?: string;
}): React.JSX.Element {
	const Icon: BadgeIcon = icons[state];
	return (
		<span className={`${styles.badge} ${styles[state]}`}>
			<Icon />
			<span>{label ?? texts.states[state]}</span>
		</span>
	);
}

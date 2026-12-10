import { texts } from '../i18n';
import { CheckIcon, DashedCircleIcon, PauseIcon, PlayIcon, WarningIcon } from './icons';
import styles from './StateBadge.module.css';

export type BadgeState = keyof typeof texts.states;

const icons = {
  active: PlayIcon,
  done: CheckIcon,
  noSignal: WarningIcon,
  idle: PauseIcon,
  neverCalled: DashedCircleIcon,
} satisfies Record<BadgeState, unknown>;

/** Estado sempre com ícone e texto, nunca só cor (RNF21). */
export function StateBadge({ state, label }: { state: BadgeState; label?: string }) {
  const Icon = icons[state];
  return (
    <span className={`${styles.badge} ${styles[state]}`}>
      <Icon />
      <span>{label ?? texts.states[state]}</span>
    </span>
  );
}

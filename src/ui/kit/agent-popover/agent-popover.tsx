import { useEffect, useRef, type RefObject } from 'react';
import { tokenTotal, type AgentCall } from '../../../domain/session';
import { trapTab } from '../../focus-trap';
import { formatTokens } from '../../format';
import { texts } from '../../texts';
import { AgentAvatar, agentColorOf, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { IconButton } from '../icon-button/icon-button';
import { CloseIcon } from '../icons/icons';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import styles from './agent-popover.module.css';

type Tokens = NonNullable<AgentCall['tokens']>;

type AgentPopoverProps = AgentIdentity & {
	open: boolean;
	triggerRef: RefObject<HTMLElement | null>;
	name: string;
	meta: string;
	description?: string | null | undefined;
	state: BadgeState;
	stateLabel?: string | undefined;
	tokens?: Tokens | null | undefined;
	note?: string | undefined;
	onClose: () => void;
};

function TokenRows({ tokens }: { tokens: Tokens }): React.JSX.Element {
	const rows: [string, number][] = [
		[texts.live.tokenParts.input, tokens.input],
		[texts.live.tokenParts.output, tokens.output],
		[texts.live.tokenParts.cacheRead, tokens.cacheRead],
		[texts.live.tokenParts.cacheWrite, tokens.cacheWrite],
		[texts.live.tokenParts.total, tokenTotal(tokens)],
	];

	return (
		<dl className={styles.tokens}>
			{rows.map(([label, value]: [string, number]) => (
				<div key={label} className={styles.row}>
					<dt className={styles.label}>{label}</dt>
					<dd className={styles.value}>{formatTokens(value)}</dd>
				</div>
			))}
		</dl>
	);
}

function focusCurrent(ref: RefObject<HTMLElement | null>): void {
	ref.current?.focus();
}

function OpenPopover({
	agentType,
	color,
	variant,
	triggerRef,
	name,
	meta,
	description,
	state,
	stateLabel,
	tokens,
	note,
	onClose,
}: Omit<AgentPopoverProps, 'open'>): React.JSX.Element {
	const panelRef: RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const closeRef: RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		closeRef.current?.focus();
		return (): void => {
			focusCurrent(triggerRef);
		};
	}, [triggerRef]);

	useEffect(() => {
		function onKeyDown(event: KeyboardEvent): void {
			const modal: Element | null =
				event.target instanceof Element ? event.target.closest('dialog[open]') : null;
			if (modal && !modal.contains(panelRef.current)) return;
			if (event.key === 'Escape') {
				event.preventDefault();
				onClose();
			} else if (panelRef.current) {
				trapTab(panelRef.current, event);
			}
		}
		document.addEventListener('keydown', onKeyDown);
		return (): void => document.removeEventListener('keydown', onKeyDown);
	}, [onClose]);

	return (
		<div
			ref={panelRef}
			role="dialog"
			aria-modal="true"
			aria-label={texts.kit.popoverLabel(name)}
			tabIndex={-1}
			className={styles.popover}
		>
			<div className={styles.header}>
				<AgentAvatar
					agentType={agentType}
					color={color}
					variant={variant}
					size="md"
					off={state === 'noSignal'}
				/>
				<div className={styles.identity}>
					<span className={styles.name} data-agent-color={agentColorOf(agentType, color)}>
						{name}
					</span>
					<span className={styles.meta}>{meta}</span>
				</div>
				<IconButton ref={closeRef} size="xs" label={texts.dialog.close} onClick={onClose}>
					<CloseIcon />
				</IconButton>
			</div>
			{description ? <p className={styles.description}>{description}</p> : null}
			<div>
				<StateBadge state={state} {...(stateLabel ? { label: stateLabel } : {})} />
			</div>
			{tokens ? <TokenRows tokens={tokens} /> : null}
			{note ? <span className={styles.meta}>{note}</span> : null}
		</div>
	);
}

export function AgentPopover({ open, ...props }: AgentPopoverProps): React.JSX.Element | null {
	return open ? <OpenPopover {...props} /> : null;
}

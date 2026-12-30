import { useId, type KeyboardEvent } from 'react';
import { callDurationMs, tokenTotal, type AgentCall, type Session } from '../../../domain/session';
import { agentColors, callBadge, callerLabel, formatTokens } from '../../format';
import { AgentAvatar, agentColorOf, type AgentColor } from '../../kit/agent-avatar/agent-avatar';
import { IconButton } from '../../kit/icon-button/icon-button';
import { CloseIcon } from '../../kit/icons/icons';
import { StateBadge, type BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './call-detail.module.css';

type Tokens = NonNullable<AgentCall['tokens']>;

interface CallDetailProps {
	ref: React.Ref<HTMLElement>;
	session: Session;
	call: AgentCall;
	now: Date;
	onClose: () => void;
}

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

export function CallDetail({
	ref,
	session,
	call,
	now,
	onClose,
}: CallDetailProps): React.JSX.Element {
	const titleId: string = useId();
	const badge: { state: BadgeState; label: string } = callBadge(
		call.status,
		callDurationMs(call, now),
	);

	const color: AgentColor | undefined = agentColors(session).get(call.agentType);

	function onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') onClose();
	}

	return (
		<section
			ref={ref}
			tabIndex={-1}
			aria-labelledby={titleId}
			data-agent-color={agentColorOf(call.agentType, color)}
			className={styles.detail}
			onKeyDown={onKeyDown}
		>
			<div className={styles.header}>
				<AgentAvatar
					agentType={call.agentType}
					color={color}
					size="md"
					off={call.status === 'no_signal'}
				/>
				<div className={styles.identity}>
					<h3 id={titleId} className={styles.name}>
						<span className={styles.hidden}>{texts.live.detailsOf}</span>
						{call.agentType}
					</h3>
					<span className={styles.caller}>{callerLabel(session, call)}</span>
				</div>
				<IconButton size="sm" label={texts.live.closeDetails} onClick={onClose}>
					<CloseIcon />
				</IconButton>
			</div>
			{call.description ? <p className={styles.description}>{call.description}</p> : null}
			<div>
				<StateBadge state={badge.state} label={badge.label} />
			</div>
			{call.tokens ? <TokenRows tokens={call.tokens} /> : null}
			{call.status === 'done' && !call.tokens ? (
				<p className={styles.caller}>{texts.live.tokensUnavailable}</p>
			) : null}
		</section>
	);
}

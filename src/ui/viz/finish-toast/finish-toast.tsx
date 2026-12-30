import { useLayoutEffect, useRef, useState } from 'react';
import { lastFinishedCall } from '../../../domain/call-changes';
import { callDurationMs, type AgentCall, type Session } from '../../../domain/session';
import { agentColors, formatDuration } from '../../format';
import { Toast } from '../../kit/toast/toast';
import { texts } from '../../texts';
import styles from './finish-toast.module.css';

interface FinishToastProps {
	session: Session;
	onFocusLost: () => void;
}

export function FinishToast({ session, onFocusLost }: FinishToastProps): React.JSX.Element | null {
	const wrapper: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const focused: React.RefObject<boolean> = useRef<boolean>(false);
	const [seen, setSeen] = useState<Session>(session);
	const [finished, setFinished] = useState<AgentCall | null>(null);
	const finishedId: string | null = finished?.id ?? null;

	useLayoutEffect(() => {
		if (finishedId === null) {
			focused.current = false;
			return;
		}
		const element: HTMLDivElement | null = wrapper.current;
		if (!focused.current || !element || element.contains(document.activeElement)) return;
		element.querySelector('button')?.focus();
	}, [finishedId]);

	if (seen !== session) {
		setSeen(session);
		if (seen.id !== session.id) setFinished(null);
		else {
			const next: AgentCall | null = lastFinishedCall(seen, session);
			if (next) setFinished(next);
		}
	}

	if (!finished) return null;

	function dismiss(): void {
		focused.current = false;
		if (wrapper.current?.contains(document.activeElement)) onFocusLost();
		setFinished(null);
	}

	return (
		<div
			ref={wrapper}
			className={styles.toast}
			onFocus={() => {
				focused.current = true;
			}}
			onBlur={(event: React.FocusEvent<HTMLDivElement>) => {
				const next: EventTarget | null = event.relatedTarget;
				if (!(next instanceof Node) || !event.currentTarget.contains(next))
					focused.current = false;
			}}
		>
			<Toast
				key={finished.id}
				silent
				agentType={finished.agentType}
				color={agentColors(session).get(finished.agentType)}
				name={finished.agentType}
				reason={texts.live.finishedIn(
					formatDuration(
						callDurationMs(finished, new Date(finished.endedAt ?? session.lastEventAt)),
					),
				)}
				onDismiss={dismiss}
			/>
		</div>
	);
}

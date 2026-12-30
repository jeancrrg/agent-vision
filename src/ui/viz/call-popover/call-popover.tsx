import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { callDurationMs, type AgentCall, type Session } from '../../../domain/session';
import { agentColors, callBadge, callerLabel } from '../../format';
import { AgentPopover } from '../../kit/agent-popover/agent-popover';
import type { BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './call-popover.module.css';

interface CallPopoverProps {
	session: Session;
	call: AgentCall;
	now: Date;
	findTrigger: (callId: string) => HTMLElement | null;
	onClose: () => void;
}

interface Point {
	left: number;
	top: number;
}

const GAP: number = 8;

function clamp(value: number, size: number, limit: number): number {
	return Math.max(GAP, Math.min(value, limit - size - GAP));
}

function placeBy(anchor: DOMRect, width: number, height: number): Point {
	const { innerWidth, innerHeight }: Window = window;
	if (anchor.right + GAP + width <= innerWidth / 2) {
		return { left: anchor.right + GAP, top: clamp(anchor.top, height, innerHeight) };
	}
	const below: number = anchor.bottom + GAP;
	const above: number = anchor.top - height - GAP;
	const wide: boolean = anchor.width > width * 1.5;
	const fitsBelow: boolean = below + height + GAP <= innerHeight;
	return {
		left: clamp(wide ? anchor.left : anchor.right - width, width, innerWidth),
		top: clamp(!wide && fitsBelow ? below : above, height, innerHeight),
	};
}

export function CallPopover({
	session,
	call,
	now,
	findTrigger,
	onClose,
}: CallPopoverProps): React.JSX.Element {
	const wrapper: RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const find: RefObject<() => HTMLElement | null> = useRef<() => HTMLElement | null>(
		(): HTMLElement | null => findTrigger(call.id),
	);
	const close: RefObject<() => void> = useRef<() => void>(onClose);
	const triggerRef: RefObject<HTMLElement | null> = useMemo(
		(): RefObject<HTMLElement | null> => ({
			get current(): HTMLElement | null {
				return find.current();
			},
		}),
		[],
	);
	const stableClose: () => void = useMemo((): (() => void) => () => close.current(), []);

	useLayoutEffect(() => {
		find.current = (): HTMLElement | null => findTrigger(call.id);
		close.current = onClose;
	});

	useLayoutEffect(() => {
		function place(): void {
			const element: HTMLDivElement | null = wrapper.current;
			const anchor: HTMLElement | null = find.current();
			if (!element || !anchor) return;
			const { left, top }: Point = placeBy(
				anchor.getBoundingClientRect(),
				element.offsetWidth,
				element.offsetHeight,
			);
			element.style.left = `${left}px`;
			element.style.top = `${top}px`;
		}
		place();
		window.addEventListener('resize', place);
		document.addEventListener('scroll', place, true);
		return (): void => {
			window.removeEventListener('resize', place);
			document.removeEventListener('scroll', place, true);
		};
	});

	useEffect(() => {
		function onPointerDown(event: PointerEvent): void {
			const target: EventTarget | null = event.target;
			if (!(target instanceof Element)) return;
			if (wrapper.current?.contains(target) || target.closest('[data-call-id]')) return;
			close.current();
		}
		document.addEventListener('pointerdown', onPointerDown);
		return (): void => document.removeEventListener('pointerdown', onPointerDown);
	}, []);

	const badge: { state: BadgeState; label: string } = callBadge(
		call.status,
		callDurationMs(call, now),
	);

	return (
		<div ref={wrapper} className={styles.anchor}>
			<AgentPopover
				open
				triggerRef={triggerRef}
				agentType={call.agentType}
				color={agentColors(session).get(call.agentType)}
				name={call.agentType}
				meta={callerLabel(session, call)}
				description={call.description}
				state={badge.state}
				stateLabel={badge.label}
				tokens={call.tokens}
				note={
					call.status === 'done' && !call.tokens
						? texts.live.tokensUnavailable
						: undefined
				}
				onClose={stableClose}
			/>
		</div>
	);
}

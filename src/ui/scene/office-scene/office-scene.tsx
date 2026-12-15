import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { agentLook, type AgentLook } from '../../../domain/agent-look';
import type { Session } from '../../../domain/session';
import { teamRoster, type RosterEntry, type RosterState } from '../../../domain/team-roster';
import { partVariable, robotSprite, spriteStyle, type SpritePart } from '../../assets/robot-sprite';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import { drawOffice, type Pose, type Robot } from '../draw-office';
import { loadOfficeArt, type OfficeArt } from '../office-art';
import {
	DESK_SLOT_WIDTH,
	LABEL_STEP,
	MAP_MIN_HEIGHT,
	MAP_WIDTH,
	officeMap,
	REST_SLOT_WIDTH,
	type AgentSpot,
	type OfficeMap,
	type Point,
} from '../office-map';
import styles from './office-scene.module.css';

interface Fit {
	pixel: number;
	ratio: number;
	width: number;
	height: number;
}

const MIN_PIXEL: number = 2;

const poses: Record<RosterState, Pose> = {
	running: 'desk',
	no_signal: 'off',
	done: 'rest',
	never_called: 'rest',
};

function useFit(viewport: React.RefObject<HTMLElement | null>): Fit {
	const [fit, setFit] = useState<Fit>({ pixel: MIN_PIXEL, ratio: 1, width: 0, height: 0 });

	useEffect(() => {
		const element: HTMLElement | null = viewport.current;
		if (!element || typeof ResizeObserver === 'undefined') return;
		const observer: ResizeObserver = new ResizeObserver((): void => {
			const ratio: number = window.devicePixelRatio || 1;
			const { clientWidth, clientHeight }: HTMLElement = element;
			const pixel: number = Math.max(
				MIN_PIXEL,
				Math.floor(
					Math.min(
						(clientWidth * ratio) / MAP_WIDTH,
						(clientHeight * ratio) / MAP_MIN_HEIGHT,
					),
				),
			);
			setFit({ pixel, ratio, width: clientWidth, height: clientHeight });
		});
		observer.observe(element);
		return (): void => observer.disconnect();
	}, [viewport]);

	return fit;
}

function watchTheme(changed: () => void): () => void {
	const observer: MutationObserver = new MutationObserver(changed);
	observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
	return (): void => observer.disconnect();
}

function currentTheme(): string {
	return document.documentElement.dataset['theme'] ?? '';
}

function useOfficeArt(): OfficeArt | null {
	const [art, setArt] = useState<OfficeArt | null>(null);

	useEffect(() => {
		let mounted: boolean = true;
		void loadOfficeArt().then((loaded: OfficeArt): void => {
			if (mounted) setArt(loaded);
		});
		return (): void => {
			mounted = false;
		};
	}, []);

	return art;
}

function robotOf(marker: Element, agentType: string | null): Robot {
	const look: AgentLook | null = agentType === null ? null : agentLook(agentType);
	const style: CSSStyleDeclaration = getComputedStyle(marker);
	return {
		sprite: robotSprite(look?.antenna ?? 'single', look?.visor ?? 'screen'),
		colors: (part: SpritePart): string => style.getPropertyValue(partVariable(part)).trim(),
	};
}

export function OfficeScene({
	session,
	team,
}: {
	session: Session;
	team: readonly string[];
}): React.JSX.Element {
	const viewport: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const stage: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const canvas: React.RefObject<HTMLCanvasElement | null> = useRef<HTMLCanvasElement>(null);
	const agents: RosterEntry[] = useMemo(
		(): RosterEntry[] => teamRoster(session, team).agents,
		[session, team],
	);
	const map: OfficeMap = useMemo((): OfficeMap => officeMap(agents.length), [agents.length]);
	const { pixel, ratio, width, height }: Fit = useFit(viewport);
	const theme: string = useSyncExternalStore(watchTheme, currentTheme);
	const art: OfficeArt | null = useOfficeArt();
	const unit: number = pixel / ratio;

	useEffect(() => {
		const surface: HTMLCanvasElement | null = canvas.current;
		const markers: HTMLElement[] = Array.from(
			stage.current?.querySelectorAll<HTMLElement>('[data-robot]') ?? [],
		);
		const [first, ...others]: HTMLElement[] = markers;
		if (!art || !surface || !first) return;
		const context: CanvasRenderingContext2D | null = surface.getContext('2d');
		if (!context) return;
		const style: CSSStyleDeclaration = getComputedStyle(surface);
		surface.width = map.width * pixel;
		surface.height = map.height * pixel;
		drawOffice(context, {
			map,
			art,
			pixel,
			wallColor: style.getPropertyValue('--scene-wall').trim(),
			shadeColor: style.getPropertyValue('--scene-shade').trim(),
			orchestrator: robotOf(first, null),
			actors: agents.flatMap(({ agentType, state }: RosterEntry, index: number) => {
				const marker: HTMLElement | undefined = others[index];
				return marker ? [{ pose: poses[state], robot: robotOf(marker, agentType) }] : [];
			}),
		});
	}, [agents, art, map, pixel, theme]);

	const at = ({ x, y }: Point): React.CSSProperties => ({ left: x * unit, top: y * unit });

	return (
		<section
			ref={viewport}
			aria-label={texts.live.office}
			tabIndex={
				height > 0 && (map.width * unit > width || map.height * unit > height)
					? 0
					: undefined
			}
			className={styles.viewport}
		>
			<div
				ref={stage}
				aria-hidden="true"
				className={styles.stage}
				style={{ width: map.width * unit, height: map.height * unit }}
			>
				<canvas
					ref={canvas}
					className={styles.canvas}
					style={{ width: map.width * unit, height: map.height * unit }}
				/>
				<span
					data-robot
					data-agent-color="gold"
					className={styles.name}
					style={{
						...spriteStyle(null),
						...at({ x: map.orchestrator.x, y: map.orchestrator.y + 1 }),
					}}
				>
					{texts.live.orchestrator}
				</span>
				{agents.map(({ agentType, state, lost }: RosterEntry, index: number) => {
					const spot: AgentSpot | undefined = map.spots[index];
					if (!spot) return null;
					const working: boolean = poses[state] === 'desk';
					const robot: Point = working ? spot.seat : spot.rest;
					const center: number = robot.x + 10;
					return (
						<div key={agentType}>
							{state === 'no_signal' || lost ? (
								<span
									className={styles.tag}
									style={at({
										x: center,
										y: working ? spot.desk.y + 3 : robot.y,
									})}
								>
									<StateBadge state="noSignal" />
								</span>
							) : null}
							<span
								data-robot
								data-agent-color={agentLook(agentType).color}
								className={styles.name}
								style={{
									...spriteStyle(agentLook(agentType).color),
									...at({
										x: center,
										y: working
											? spot.desk.y + 59 + spot.rank * LABEL_STEP
											: spot.rest.y + 21,
									}),
									maxWidth: (working ? DESK_SLOT_WIDTH : REST_SLOT_WIDTH) * unit,
								}}
							>
								{agentType}
							</span>
						</div>
					);
				})}
			</div>
		</section>
	);
}

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '../../../domain/session';
import { teamRoster, type RosterEntry } from '../../../domain/team-roster';
import { orchestratorName } from '../../format';
import { Tag } from '../../kit/tag/tag';
import { texts } from '../../texts';
import { tokens, type Tema } from '../../tokens/tokens';
import { drawOffice } from '../draw-office';
import { fitScale, MAP_HEIGHT, MAP_WIDTH, placeActors, type Actor } from '../office-plan';
import { createOfficeSprites, type OfficeSprites } from '../office-sprites';
import { SceneLabels } from '../scene-labels/scene-labels';
import { ScreenLines } from '../screen-lines/screen-lines';
import styles from './office-scene.module.css';

interface Stage {
	ratio: number;
	width: number;
	height: number;
}

function useStage(viewport: React.RefObject<HTMLElement | null>): Stage {
	const [stage, setStage] = useState<Stage>({ ratio: 1, width: 0, height: 0 });

	useEffect(() => {
		const element: HTMLElement | null = viewport.current;
		if (!element || typeof ResizeObserver === 'undefined') return;
		const observer: ResizeObserver = new ResizeObserver((): void => {
			setStage({
				ratio: window.devicePixelRatio || 1,
				width: element.clientWidth,
				height: element.clientHeight,
			});
		});
		observer.observe(element);
		return (): void => observer.disconnect();
	}, [viewport]);

	return stage;
}

function sameActor(first: Actor, second: Actor | undefined): boolean {
	return (
		first.agentType === second?.agentType &&
		first.pose === second.pose &&
		first.state === second.state &&
		first.lost === second.lost &&
		first.color === second.color &&
		first.x === second.x &&
		first.y === second.y
	);
}

function useStableActors(next: Actor[]): Actor[] {
	const [stable, setStable] = useState<Actor[]>(next);
	const same: boolean =
		stable.length === next.length &&
		stable.every((actor: Actor, index: number): boolean => sameActor(actor, next[index]));
	if (same) return stable;
	setStable(next);
	return next;
}

function watchTheme(changed: () => void): () => void {
	const observer: MutationObserver = new MutationObserver(changed);
	observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
	return (): void => observer.disconnect();
}

function currentTheme(): Tema {
	return document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light';
}

function EmptyNotice({
	session,
	emptyText = texts.live.empty,
	children,
}: {
	session: Session | null;
	emptyText?: string | undefined;
	children?: React.ReactNode;
}): React.JSX.Element {
	return (
		<div className={styles.overlay}>
			<div className={styles.notice}>
				<div role="status" className={styles.message}>
					{session ? (
						<p>
							{session.status === 'inactive'
								? texts.live.sessionIdle
								: texts.live.sessionEnded}
						</p>
					) : (
						<>
							<h2>{texts.live.emptyTitle}</h2>
							<p>{emptyText}</p>
						</>
					)}
				</div>
				{children}
			</div>
		</div>
	);
}

export function OfficeScene({
	session,
	lightsOff = false,
	emptyText,
	children,
}: {
	session: Session | null;
	lightsOff?: boolean;
	emptyText?: string | undefined;
	children?: React.ReactNode;
}): React.JSX.Element {
	const viewport: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const canvas: React.RefObject<HTMLCanvasElement | null> = useRef<HTMLCanvasElement>(null);
	const sprites: React.RefObject<OfficeSprites | null> = useRef<OfficeSprites>(null);
	const vacant: boolean = lightsOff || session?.status !== 'active';
	const agents: RosterEntry[] = useMemo(
		(): RosterEntry[] => (session?.status === 'active' ? teamRoster(session).agents : []),
		[session],
	);
	const actors: Actor[] = useStableActors(useMemo((): Actor[] => placeActors(agents), [agents]));
	const outOfScene: number = agents.length - actors.length;
	const { ratio, width, height }: Stage = useStage(viewport);
	const theme: Tema = useSyncExternalStore(watchTheme, currentTheme);
	const shadeTheme: Tema = vacant ? 'dark' : theme;
	const scale: number = fitScale(width, height);
	const size: { width: number; height: number } = {
		width: MAP_WIDTH * scale,
		height: MAP_HEIGHT * scale,
	};

	useEffect(() => {
		const surface: HTMLCanvasElement | null = canvas.current;
		if (!surface) return;
		const context: CanvasRenderingContext2D | null = surface.getContext('2d');
		if (!context) return;
		sprites.current ??= createOfficeSprites();
		surface.width = Math.round(MAP_WIDTH * scale * ratio);
		surface.height = Math.round(MAP_HEIGHT * scale * ratio);
		drawOffice(context, {
			sprites: sprites.current,
			shadeColor: tokens(shadeTheme)['scene-shade'],
			actors,
			vacant,
		});
	}, [actors, ratio, scale, shadeTheme, vacant]);

	return (
		<div className={styles.office}>
			<section
				ref={viewport}
				aria-label={texts.live.office}
				tabIndex={
					height > 0 && (size.width > width || size.height > height) ? 0 : undefined
				}
				className={styles.viewport}
			>
				<div aria-hidden="true" className={styles.stage} style={size}>
					<canvas ref={canvas} className={styles.canvas} style={size} />
					{session && !vacant ? (
						<>
							<ScreenLines actors={actors} scale={scale} />
							<SceneLabels
								actors={actors}
								scale={scale}
								orchestrator={orchestratorName(session)}
							/>
						</>
					) : null}
				</div>
			</section>
			{vacant ? (
				<EmptyNotice session={lightsOff ? null : session} emptyText={emptyText}>
					{children}
				</EmptyNotice>
			) : null}
			{outOfScene > 0 ? (
				<div className={styles.excess}>
					<Tag>
						<span aria-hidden="true">+{outOfScene}</span>
						<span className={styles.hidden}>{texts.live.outOfScene(outOfScene)}</span>
					</Tag>
				</div>
			) : null}
		</div>
	);
}

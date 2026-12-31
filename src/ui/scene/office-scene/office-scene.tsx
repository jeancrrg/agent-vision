import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '../../../domain/session';
import { orchestratorName } from '../../format';
import { Tag } from '../../kit/tag/tag';
import { texts } from '../../texts';
import { tokens, type Tema } from '../../tokens/tokens';
import { createCrewStage, type CrewStage } from '../crew-stage';
import { drawOffice } from '../draw-office';
import { fitScale, MAP_HEIGHT, MAP_WIDTH, type Actor } from '../office-plan';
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

const REDUCED_MOTION: string = '(prefers-reduced-motion: reduce)';

function watchMotion(changed: () => void): () => void {
	if (typeof window.matchMedia !== 'function') return (): void => undefined;
	const query: MediaQueryList = window.matchMedia(REDUCED_MOTION);
	query.addEventListener('change', changed);
	return (): void => query.removeEventListener('change', changed);
}

function prefersStill(): boolean {
	return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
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
	const [crew] = useState<CrewStage>(createCrewStage);
	const still: boolean = useSyncExternalStore(watchMotion, prefersStill);
	const actors: readonly Actor[] = useSyncExternalStore(crew.subscribe, crew.actors);
	const outOfScene: number = useSyncExternalStore(crew.subscribe, crew.outOfScene);

	// Layout effects, so that a frame of the previous session is never painted.
	useLayoutEffect((): void => crew.setStill(still), [crew, still]);
	useLayoutEffect((): void => crew.show(lightsOff ? null : session), [crew, session, lightsOff]);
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
		// Assigning a size clears the canvas, so it only happens when the size changes.
		const bufferWidth: number = Math.round(MAP_WIDTH * scale * ratio);
		const bufferHeight: number = Math.round(MAP_HEIGHT * scale * ratio);
		if (surface.width !== bufferWidth) surface.width = bufferWidth;
		if (surface.height !== bufferHeight) surface.height = bufferHeight;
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

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '../../../domain/session';
import { teamRoster } from '../../../domain/team-roster';
import { texts } from '../../texts';
import { tokens, type Tema } from '../../tokens/tokens';
import { drawOffice } from '../draw-office';
import { fitScale, MAP_HEIGHT, MAP_WIDTH, placeActors, type Actor } from '../office-plan';
import { createOfficeSprites, type OfficeSprites } from '../office-sprites';
import { SceneLabels } from '../scene-labels/scene-labels';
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

export function OfficeScene({
	session,
	team,
}: {
	session: Session;
	team: readonly string[];
}): React.JSX.Element {
	const viewport: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const canvas: React.RefObject<HTMLCanvasElement | null> = useRef<HTMLCanvasElement>(null);
	const sprites: React.RefObject<OfficeSprites | null> = useRef<OfficeSprites>(null);
	const actors: Actor[] = useStableActors(
		useMemo((): Actor[] => placeActors(teamRoster(session, team).agents), [session, team]),
	);
	const { ratio, width, height }: Stage = useStage(viewport);
	const theme: Tema = useSyncExternalStore(watchTheme, currentTheme);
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
			shadeColor: tokens(theme)['scene-shade'],
			actors,
		});
	}, [actors, ratio, scale, theme]);

	return (
		<section
			ref={viewport}
			aria-label={texts.live.office}
			tabIndex={height > 0 && (size.width > width || size.height > height) ? 0 : undefined}
			className={styles.viewport}
		>
			<div aria-hidden="true" className={styles.stage} style={size}>
				<canvas ref={canvas} className={styles.canvas} style={size} />
				<SceneLabels actors={actors} scale={scale} />
			</div>
		</section>
	);
}

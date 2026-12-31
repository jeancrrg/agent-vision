import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { bayIndex, ORCHESTRATOR_SCREEN, screenArea, type Actor, type Area } from '../office-plan';
import styles from './screen-lines.module.css';

const STEP_MS: number = 120;
// Steps between neighbouring bays, so the monitors do not move together.
const BAY_LAG_STEPS: number = 7;
const LINES: readonly string[] = ['line1', 'line2', 'line3', 'line4', 'line5'];

type BlockStyle = React.CSSProperties & Record<'--sprite-base' | '--art' | '--delay', string>;

function blockStyle(area: Area, color: number | null, delayMs: number, scale: number): BlockStyle {
	return {
		...spriteStyle(color),
		'--art': `${scale}px`,
		'--delay': `${delayMs}ms`,
		left: area.x * scale,
		top: area.y * scale,
		width: area.width * scale,
		height: area.height * scale,
	};
}

function bayStyle({ agentType, color, x, y }: Actor, scale: number): BlockStyle {
	return blockStyle(
		screenArea({ x, y }),
		color ?? agentLook(agentType).color,
		-bayIndex({ x, y }) * BAY_LAG_STEPS * STEP_MS,
		scale,
	);
}

function Screen({ style }: { style: BlockStyle }): React.JSX.Element {
	return (
		<div className={styles.screen} style={style}>
			{LINES.map((line: string) => (
				<span key={line} className={`${styles.line} ${styles[line]}`} />
			))}
			<span className={styles.cursor} />
		</div>
	);
}

export function ScreenLines({
	actors,
	scale,
}: {
	actors: readonly Actor[];
	scale: number;
}): React.JSX.Element {
	return (
		<>
			{actors
				.filter(({ pose, spot }: Actor): boolean => pose === 'seated' && spot === 'bay')
				.map((actor: Actor) => (
					<Screen key={actor.agentType} style={bayStyle(actor, scale)} />
				))}
			{actors.some(({ spot }: Actor): boolean => spot === 'visitor') ? (
				// A key no agent type can have, as it has a space.
				<Screen
					key="orchestrator screen"
					style={blockStyle(ORCHESTRATOR_SCREEN, null, 0, scale)}
				/>
			) : null}
		</>
	);
}

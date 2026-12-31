import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { bayIndex, screenArea, type Actor, type Area } from '../office-plan';
import styles from './screen-lines.module.css';

const STEP_MS: number = 120;
// Steps between neighbouring bays, so the monitors do not move together.
const BAY_LAG_STEPS: number = 7;
const LINES: readonly string[] = ['line1', 'line2', 'line3', 'line4', 'line5'];

function blockStyle(
	{ agentType, color, x, y }: Actor,
	scale: number,
): React.CSSProperties & Record<'--sprite-base' | '--art' | '--delay', string> {
	const area: Area = screenArea({ x, y });
	return {
		...spriteStyle(color ?? agentLook(agentType).color),
		'--art': `${scale}px`,
		'--delay': `${-bayIndex({ x, y }) * BAY_LAG_STEPS * STEP_MS}ms`,
		left: area.x * scale,
		top: area.y * scale,
		width: area.width * scale,
		height: area.height * scale,
	};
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
				.filter(({ pose }: Actor): boolean => pose === 'seated')
				.map((actor: Actor) => (
					<div
						key={actor.agentType}
						className={styles.screen}
						style={blockStyle(actor, scale)}
					>
						{LINES.map((line: string) => (
							<span key={line} className={`${styles.line} ${styles[line]}`} />
						))}
						<span className={styles.cursor} />
					</div>
				))}
		</>
	);
}

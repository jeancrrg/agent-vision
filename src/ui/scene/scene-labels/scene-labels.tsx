import { useMemo } from 'react';
import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { CheckIcon, DashedCircleIcon, PlayIcon, WarningIcon } from '../../kit/icons/icons';
import { texts } from '../../texts';
import {
	placeLabels,
	type RobotLabel,
	type SceneState,
	type StateTag,
	type Tag,
} from '../office-labels';
import type { Actor } from '../office-plan';
import styles from './scene-labels.module.css';

type StateIcon = () => React.JSX.Element;

const icons: Readonly<Record<SceneState, StateIcon>> = {
	active: PlayIcon,
	done: CheckIcon,
	noSignal: WarningIcon,
	neverCalled: DashedCircleIcon,
};

function at({ x, y }: Tag): React.CSSProperties {
	return { left: x, top: y };
}

export function SceneLabels({
	actors,
	scale,
}: {
	actors: readonly Actor[];
	scale: number;
}): React.JSX.Element {
	const labels: RobotLabel[] = useMemo(
		(): RobotLabel[] => placeLabels(actors, scale),
		[actors, scale],
	);
	return (
		<div className={styles.layer}>
			{labels.map(({ agentType, name, states }: RobotLabel) => (
				<div key={agentType ?? ''}>
					{states.map((tag: StateTag) => {
						const Icon: StateIcon = icons[tag.state];
						return (
							<span
								key={tag.state}
								className={`${styles.state} ${styles[tag.state]}`}
								style={{ ...at(tag), width: tag.width }}
							>
								<Icon />
								{texts.live.sceneStates[tag.state]}
							</span>
						);
					})}
					<span
						className={styles.name}
						style={{
							...spriteStyle(agentType === null ? null : agentLook(agentType).color),
							...at(name),
							width: name.width,
						}}
					>
						{agentType ?? texts.live.orchestrator}
					</span>
				</div>
			))}
		</div>
	);
}

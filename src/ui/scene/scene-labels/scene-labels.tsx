import { useMemo } from 'react';
import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { CheckIcon, PlayIcon, WarningIcon } from '../../kit/icons/icons';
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
};

function at({ x, y }: Tag): React.CSSProperties {
	return { left: x, top: y };
}

export function SceneLabels({
	actors,
	scale,
	orchestratorName = texts.live.orchestrator,
}: {
	actors: readonly Actor[];
	scale: number;
	orchestratorName?: string | undefined;
}): React.JSX.Element {
	const labels: RobotLabel[] = useMemo(
		(): RobotLabel[] => placeLabels(actors, scale, orchestratorName),
		[actors, scale, orchestratorName],
	);
	const colorOf = (agentType: string): number =>
		actors.find((actor: Actor): boolean => actor.agentType === agentType)?.color ??
		agentLook(agentType).color;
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
							...spriteStyle(agentType === null ? null : colorOf(agentType)),
							...at(name),
							width: name.width,
						}}
					>
						{agentType ?? orchestratorName}
					</span>
				</div>
			))}
		</div>
	);
}

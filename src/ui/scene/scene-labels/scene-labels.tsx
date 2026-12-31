import { useMemo } from 'react';
import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { placeLabels, type NameLabel } from '../office-labels';
import type { Actor } from '../office-plan';
import styles from './scene-labels.module.css';

export function SceneLabels({
	actors,
	scale,
	orchestrator,
}: {
	actors: readonly Actor[];
	scale: number;
	orchestrator: string;
}): React.JSX.Element {
	const labels: NameLabel[] = useMemo(
		(): NameLabel[] => placeLabels(actors, scale, orchestrator),
		[actors, scale, orchestrator],
	);
	const colorOf = (agentType: string): number =>
		actors.find((actor: Actor): boolean => actor.agentType === agentType)?.color ??
		agentLook(agentType).color;

	return (
		<div className={styles.layer}>
			{labels.map(({ agentType, text, width, x, y }: NameLabel) => (
				<span
					key={agentType ?? ''}
					className={styles.name}
					style={{
						...spriteStyle(agentType === null ? null : colorOf(agentType)),
						left: x,
						top: y,
						width,
					}}
				>
					{text}
				</span>
			))}
		</div>
	);
}

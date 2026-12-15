import { agentLook, type AgentLook } from '../../../domain/agent-look';
import { robotSprite, SPRITE_SIZE, spriteStyle, type SpriteLayer } from '../../assets/robot-sprite';
import styles from './agent-avatar.module.css';

interface AgentAvatarProps {
	agentType: string | null;
	size: 'sm' | 'md';
	off?: boolean;
}

export function AgentAvatar({ agentType, size, off = false }: AgentAvatarProps): React.JSX.Element {
	const look: AgentLook | null = agentType === null ? null : agentLook(agentType);

	return (
		<svg
			aria-hidden="true"
			focusable="false"
			data-agent-color={look?.color ?? 'gold'}
			style={spriteStyle(look?.color ?? null)}
			className={`${styles.avatar} ${styles[size]} ${off ? styles.off : ''}`}
			viewBox={`0 0 ${SPRITE_SIZE} ${SPRITE_SIZE}`}
			shapeRendering="crispEdges"
		>
			{robotSprite(look?.antenna ?? 'single', look?.visor ?? 'screen').map(
				({ part, path }: SpriteLayer) => (
					<path key={part} d={path} className={styles[part]} />
				),
			)}
		</svg>
	);
}

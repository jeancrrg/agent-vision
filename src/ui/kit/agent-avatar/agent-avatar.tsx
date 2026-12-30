import {
	agentLook,
	type AgentAntenna,
	type AgentLook,
	type AgentVisor,
} from '../../../domain/agent-look';
import heads from '../../assets/pixel/cabecas.svg?raw';
import { type SpritePart, spriteStyle } from '../../assets/robot-sprite';
import { texts } from '../../texts';
import styles from './agent-avatar.module.css';

export type AgentColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface AgentIdentity {
	agentType: string | null;
	color?: AgentColor | undefined;
	variant?: number | undefined;
}

type AgentAvatarProps = AgentIdentity & {
	size: 'sm' | 'md' | 'lg';
	off?: boolean;
	labelled?: boolean;
};

const AGENT_COLORS: readonly AgentColor[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const HEAD_SIZE: number = 20;
const HEAD_STRIDE: number = 22;
const HEAD_INSET: number = 1;
const HEAD_COUNT: number = 12;

const PARTS: Readonly<Record<string, SpritePart>> = {
	K: 'outline',
	L: 'body',
	W: 'light',
	B: 'base',
	D: 'shade',
	E: 'eye',
	V: 'visor',
	X: 'mouth',
	M: 'neck',
	N: 'metal',
	G: 'waist',
};

interface HeadLayer {
	part: SpritePart;
	path: string;
}

function parseHeads(source: string): readonly (readonly HeadLayer[])[] {
	const parsed: Map<SpritePart, string>[] = Array.from(
		{ length: HEAD_COUNT },
		(): Map<SpritePart, string> => new Map<SpritePart, string>(),
	);
	for (const path of source.matchAll(/<path fill="(\w)" d="([^"]+)"/g)) {
		const part: SpritePart | undefined = PARTS[path[1] ?? ''];
		if (!part) continue;
		for (const rect of (path[2] ?? '').matchAll(/M(\d+) [^z]+z/g)) {
			const head: Map<SpritePart, string> | undefined =
				parsed[Math.floor(Number(rect[1]) / HEAD_STRIDE)];
			head?.set(part, `${head.get(part) ?? ''}${rect[0]}`);
		}
	}
	return parsed.map((head: Map<SpritePart, string>): HeadLayer[] =>
		[...head].map(([part, path]: [SpritePart, string]): HeadLayer => ({ part, path })),
	);
}

const HEADS: readonly (readonly HeadLayer[])[] = parseHeads(heads);

const ANTENNA_ORDER: readonly AgentAntenna[] = ['single', 'double', 'box'];
const VISOR_ORDER: readonly AgentVisor[] = ['screen', 'band', 'lenses'];

export function variantOf(look: AgentLook | null): number {
	if (!look) return 0;
	return (
		ANTENNA_ORDER.indexOf(look.antenna) * VISOR_ORDER.length + VISOR_ORDER.indexOf(look.visor)
	);
}

export function toAgentColor(color: number | undefined): AgentColor | undefined {
	return AGENT_COLORS.find((candidate: AgentColor): boolean => candidate === color);
}

export function agentColorOf(agentType: string | null, color?: AgentColor): AgentColor | 'gold' {
	if (agentType === null) return 'gold';
	if (color !== undefined) return color;
	return toAgentColor(agentLook(agentType).color) ?? 1;
}

export function AgentAvatar({
	agentType,
	color,
	variant,
	size,
	off = false,
	labelled = false,
}: AgentAvatarProps): React.JSX.Element {
	const resolved: AgentColor | 'gold' = agentColorOf(agentType, color);
	const head: number =
		(variant ?? variantOf(agentType === null ? null : agentLook(agentType))) % HEAD_COUNT;
	const name: string = agentType ?? texts.live.orchestrator;
	const style: React.CSSProperties & Record<'--sprite-base', string> = off
		? { '--sprite-base': 'var(--robot-metal)' }
		: spriteStyle(resolved === 'gold' ? null : resolved);

	return (
		<svg
			{...(labelled
				? { role: 'img', 'aria-label': off ? texts.kit.avatarNoSignal(name) : name }
				: { 'aria-hidden': true })}
			focusable="false"
			data-agent-color={resolved}
			style={style}
			className={`${styles.avatar} ${styles[size]} ${off ? styles.off : ''}`}
			viewBox={`${head * HEAD_STRIDE + HEAD_INSET} 0 ${HEAD_SIZE} ${HEAD_SIZE}`}
			shapeRendering="crispEdges"
		>
			{HEADS[head]?.map(({ part, path }: HeadLayer) => (
				<path key={part} d={path} className={styles[part]} />
			))}
		</svg>
	);
}

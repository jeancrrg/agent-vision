export type AgentAntenna = 'single' | 'double' | 'box';

export type AgentVisor = 'screen' | 'band' | 'lenses';

export interface AgentLook {
	color: number;
	antenna: AgentAntenna;
	visor: AgentVisor;
}

const AGENT_COLORS: number = 12;
const ANTENNAS: readonly AgentAntenna[] = ['single', 'double', 'box'];
const VISORS: readonly AgentVisor[] = ['screen', 'band', 'lenses'];
const HASH_OFFSET: number = 2166136261;
const HASH_PRIME: number = 16777619;

function hashOf(name: string): number {
	let hash: number = HASH_OFFSET;
	for (const character of name) {
		hash = Math.imul(hash ^ character.charCodeAt(0), HASH_PRIME) >>> 0;
	}
	return hash;
}

export function colorOfAppearance(index: number): number {
	return (index % AGENT_COLORS) + 1;
}

export function agentLook(name: string): AgentLook {
	const hash: number = hashOf(name);
	return {
		color: (hash % AGENT_COLORS) + 1,
		antenna: ANTENNAS[(hash >>> 8) % ANTENNAS.length] ?? 'single',
		visor: VISORS[(hash >>> 16) % VISORS.length] ?? 'screen',
	};
}

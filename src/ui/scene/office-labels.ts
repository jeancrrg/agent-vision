import type { RosterState } from '../../domain/team-roster';
import { texts } from '../texts';
import {
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
	type Actor,
	type Area,
	type Point,
	type Pose,
} from './office-plan';

export type SceneState = keyof typeof texts.live.sceneStates;

export interface Tag extends Point {
	width: number;
}

export interface StateTag extends Tag {
	state: SceneState;
}

export interface RobotLabel {
	agentType: string | null;
	name: Tag;
	states: StateTag[];
}

interface Subject {
	agentType: string | null;
	states: SceneState[];
	body: Area;
}

const sceneStates: Readonly<Record<RosterState, SceneState>> = {
	running: 'active',
	no_signal: 'noSignal',
	done: 'done',
};

const bodyHeights: Readonly<Record<Pose, number>> = { seated: 36, standing: 32, off: 32 };
const BODY_WIDTH: number = 20;
const ORCHESTRATOR_BODY: Area = { ...ORCHESTRATOR_SEAT, width: 22, height: 36 };

const CHAR_WIDTH: number = 6;
const NAME_CHAR_WIDTH: number = 8;
const NAME_HEIGHT: number = 12;
const NAME_PADDING: number = 8;
const NAME_MAX_WIDTH: number = 116;
const STATE_HEIGHT: number = 16;
const STATE_CHROME: number = 28;
const GAP: number = 1;
const SEARCH_STEP: number = 4;

function statesOf({ state, lost }: Actor): SceneState[] {
	const own: SceneState = sceneStates[state];
	return lost && own !== 'noSignal' ? [own, 'noSignal'] : [own];
}

function overlaps(first: Area, second: Area): boolean {
	return (
		first.x < second.x + second.width &&
		second.x < first.x + first.width &&
		first.y < second.y + second.height &&
		second.y < first.y + first.height
	);
}

function clamp(value: number, max: number): number {
	return Math.round(Math.min(Math.max(value, 0), max));
}

function stacked(
	subject: Subject,
	nameWidth: number,
	center: number,
	top: number,
): { label: RobotLabel; boxes: Area[] } {
	const states: StateTag[] = subject.states.map((state: SceneState, index: number): StateTag => {
		const width: number = STATE_CHROME + texts.live.sceneStates[state].length * CHAR_WIDTH;
		return { state, width, x: center - width / 2, y: top + index * (STATE_HEIGHT + GAP) };
	});
	const name: Tag = {
		width: nameWidth,
		x: center - nameWidth / 2,
		y: top + states.length * (STATE_HEIGHT + GAP),
	};
	return {
		label: { agentType: subject.agentType, name, states },
		boxes: [
			...states.map(({ x, y, width }: StateTag): Area => ({
				x,
				y,
				width,
				height: STATE_HEIGHT,
			})),
			{ ...name, height: NAME_HEIGHT },
		],
	};
}

function within(
	placement: { label: RobotLabel; boxes: Area[] },
	scale: number,
): { label: RobotLabel; boxes: Area[] } {
	const left: number = Math.min(...placement.boxes.map(({ x }: Area): number => x));
	const right: number = Math.max(
		...placement.boxes.map(({ x, width }: Area): number => x + width),
	);
	const top: number = Math.min(...placement.boxes.map(({ y }: Area): number => y));
	const bottom: number = Math.max(
		...placement.boxes.map(({ y, height }: Area): number => y + height),
	);
	const dx: number = clamp(left, Math.floor(MAP_WIDTH * scale) - Math.ceil(right - left)) - left;
	const dy: number = clamp(top, Math.floor(MAP_HEIGHT * scale) - Math.ceil(bottom - top)) - top;
	const move = <Item extends Point>(item: Item): Item => ({
		...item,
		x: Math.round(item.x + dx),
		y: Math.round(item.y + dy),
	});
	return {
		label: {
			...placement.label,
			name: move(placement.label.name),
			states: placement.label.states.map(move),
		},
		boxes: placement.boxes.map(move),
	};
}

function* candidates(
	subject: Subject,
	scale: number,
	orchestrator: string,
): Generator<{ label: RobotLabel; boxes: Area[] }, void, undefined> {
	const { body }: Subject = subject;
	const nameText: string = subject.agentType ?? orchestrator;
	const nameWidth: number = Math.min(
		NAME_MAX_WIDTH,
		NAME_PADDING + nameText.length * NAME_CHAR_WIDTH,
	);
	const center: number = (body.x + body.width / 2) * scale;
	const head: number = body.y * scale - GAP;
	const feet: number = (body.y + body.height) * scale + GAP;
	const statesHeight: number = subject.states.length * (STATE_HEIGHT + GAP);
	const height: number = statesHeight + NAME_HEIGHT;

	const split: { label: RobotLabel; boxes: Area[] } = stacked(
		subject,
		nameWidth,
		center,
		head - statesHeight,
	);
	const nameBox: Area | undefined = split.boxes.at(-1);
	if (nameBox) nameBox.y = feet;
	split.label.name.y = feet;

	yield within(split, scale);
	const reach: number = Math.ceil((MAP_HEIGHT * scale) / SEARCH_STEP);
	for (let step: number = 0; step <= reach; step += 1) {
		for (let side: number = 0; side <= step; side += 1) {
			const dy: number = (step - side) * SEARCH_STEP;
			for (const dx of side === 0 ? [0] : [-side * SEARCH_STEP, side * SEARCH_STEP]) {
				yield within(stacked(subject, nameWidth, center + dx, feet + dy), scale);
				yield within(stacked(subject, nameWidth, center + dx, head - height - dy), scale);
			}
		}
	}
}

export function placeLabels(
	actors: readonly Actor[],
	scale: number,
	orchestrator: string = texts.live.orchestrator,
): RobotLabel[] {
	const subjects: Subject[] = [
		{ agentType: null, states: [], body: ORCHESTRATOR_BODY },
		...actors.map((actor: Actor): Subject => ({
			agentType: actor.agentType,
			states: statesOf(actor),
			body: { x: actor.x, y: actor.y, width: BODY_WIDTH, height: bodyHeights[actor.pose] },
		})),
	];
	const bodies: Area[] = subjects.map(({ body }: Subject): Area => ({
		x: body.x * scale,
		y: body.y * scale,
		width: body.width * scale,
		height: body.height * scale,
	}));
	const taken: Area[] = [];

	function fits(boxes: readonly Area[], obstacles: readonly Area[]): boolean {
		return boxes.every((box: Area): boolean =>
			obstacles.every((obstacle: Area): boolean => !overlaps(box, obstacle)),
		);
	}

	return subjects.map((subject: Subject): RobotLabel => {
		let chosen: { label: RobotLabel; boxes: Area[] } | undefined;
		let first: { label: RobotLabel; boxes: Area[] } | undefined;
		let clearOfLabels: { label: RobotLabel; boxes: Area[] } | undefined;
		for (const option of candidates(subject, scale, orchestrator)) {
			first ??= option;
			if (!fits(option.boxes, taken)) continue;
			clearOfLabels ??= option;
			if (fits(option.boxes, bodies)) {
				chosen = option;
				break;
			}
		}
		chosen ??= clearOfLabels ?? first;
		if (!chosen)
			return { agentType: subject.agentType, name: { x: 0, y: 0, width: 0 }, states: [] };
		taken.push(...chosen.boxes);
		return chosen.label;
	});
}

import {
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
	type Actor,
	type Area,
	type Point,
	type Pose,
} from './office-plan';

export interface NameLabel extends Point {
	agentType: string | null;
	text: string;
	width: number;
}

interface Subject extends Point {
	agentType: string | null;
	text: string;
	pose: Pose;
}

const LABEL_HEIGHT: number = 12;
const LABEL_GAP: number = 1;
const LABEL_STEP: number = LABEL_HEIGHT + LABEL_GAP;
const LABEL_MAX_WIDTH: number = 116;
const LABEL_PADDING: number = 8;
const LETTER_WIDTH: number = 8;
// Art pixels, measured from the top left corner of the robot.
const ROBOT_CENTER: number = 11;
const ROBOT_HEIGHT: number = 36;
const CHAIR_BOTTOM: number = 38;

const ORDER: Readonly<Record<Pose, number>> = { seated: 0, off: 1, standing: 2 };

function topsOf({ y, pose }: Subject, scale: number): number[] {
	const steps: number[] = Array.from(
		{ length: Math.ceil((MAP_HEIGHT * scale) / LABEL_STEP) },
		(_: unknown, index: number): number => index * LABEL_STEP,
	);
	if (pose === 'seated') {
		const belowChair: number = Math.round((y + CHAIR_BOTTOM) * scale) + LABEL_GAP;
		return steps.map((step: number): number => belowChair + step);
	}
	const aboveHead: number = Math.round(y * scale) - LABEL_STEP;
	const belowFeet: number = Math.round((y + ROBOT_HEIGHT) * scale) + LABEL_GAP;
	return steps.flatMap((step: number): number[] => [aboveHead - step, belowFeet + step]);
}

function overlaps(first: Area, second: Area): boolean {
	return (
		first.x < second.x + second.width &&
		second.x < first.x + first.width &&
		first.y < second.y + second.height &&
		second.y < first.y + first.height
	);
}

export function placeLabels(
	actors: readonly Actor[],
	scale: number,
	orchestrator: string,
): NameLabel[] {
	const team: Subject[] = actors
		.map(({ agentType, pose, x, y }: Actor): Subject => ({
			agentType,
			text: agentType,
			pose,
			x,
			y,
		}))
		.sort(
			(first: Subject, second: Subject): number =>
				ORDER[first.pose] - ORDER[second.pose] || first.y - second.y || first.x - second.x,
		);
	const subjects: Subject[] = [
		{ agentType: null, text: orchestrator, pose: 'standing', ...ORCHESTRATOR_SEAT },
		...team,
	];
	const placed: Area[] = [];

	return subjects.map((subject: Subject): NameLabel => {
		const { agentType, text } = subject;
		const width: number = Math.min(
			LABEL_MAX_WIDTH,
			LABEL_PADDING + LETTER_WIDTH * [...text].length,
		);
		const centered: number = Math.round((subject.x + ROBOT_CENTER) * scale - width / 2);
		const x: number = Math.max(0, Math.min(centered, MAP_WIDTH * scale - width));
		const areaAt = (y: number): Area => ({ x, y, width, height: LABEL_HEIGHT });
		const tops: number[] = topsOf(subject, scale);
		const free: number | undefined = tops.find(
			(top: number): boolean =>
				top >= 0 &&
				top + LABEL_HEIGHT <= MAP_HEIGHT * scale &&
				!placed.some((other: Area): boolean => overlaps(areaAt(top), other)),
		);
		const y: number = free ?? tops[0] ?? 0;
		placed.push(areaAt(y));
		return { agentType, text, width, x, y };
	});
}

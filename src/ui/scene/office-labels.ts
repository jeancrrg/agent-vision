import {
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
	type Actor,
	type Area,
	type Point,
	type Pose,
	type Spot,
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
	spot: Spot;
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

function topsOf({ y, pose, spot }: Subject, scale: number): number[] {
	const steps: number[] = Array.from(
		{ length: Math.ceil((MAP_HEIGHT * scale) / LABEL_STEP) },
		(_: unknown, index: number): number => index * LABEL_STEP,
	);
	const bottom: number = pose === 'seated' ? CHAIR_BOTTOM : ROBOT_HEIGHT;
	const below: number = Math.round((y + bottom) * scale) + LABEL_GAP;
	if (pose === 'seated' && spot !== 'visitor') {
		return steps.map((step: number): number => below + step);
	}
	const above: number = Math.round(y * scale) - LABEL_STEP;
	// The queue stands right below the visitor chairs, so every place above is tried first.
	if (spot === 'visitor') {
		return [
			...steps.map((step: number): number => above - step),
			...steps.map((step: number): number => below + step),
		];
	}
	// In the queue the name goes under the robot first, away from who sits right above.
	return steps.flatMap((step: number): number[] =>
		spot === 'queue' ? [below + step, above - step] : [above - step, below + step],
	);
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
		.map(({ agentType, pose, spot, x, y }: Actor): Subject => ({
			agentType,
			text: agentType,
			pose,
			spot,
			x,
			y,
		}))
		.sort(
			(first: Subject, second: Subject): number =>
				// Walking robots come last: their names are drawn over the others.
				Number(first.spot === 'walking') - Number(second.spot === 'walking') ||
				ORDER[first.pose] - ORDER[second.pose] ||
				first.y - second.y ||
				first.x - second.x,
		);
	const subjects: Subject[] = [
		{
			agentType: null,
			text: orchestrator,
			pose: 'standing',
			spot: 'rest',
			...ORCHESTRATOR_SEAT,
		},
		...team,
	];
	const placed: Area[] = [];

	return subjects.map((subject: Subject): NameLabel => {
		const { agentType, text, spot } = subject;
		const width: number = Math.min(
			LABEL_MAX_WIDTH,
			LABEL_PADDING + LETTER_WIDTH * [...text].length,
		);
		const centered: number = Math.round((subject.x + ROBOT_CENTER) * scale - width / 2);
		const x: number = Math.max(0, Math.min(centered, MAP_WIDTH * scale - width));
		const areaAt = (y: number): Area => ({ x, y, width, height: LABEL_HEIGHT });
		// A walking robot keeps its name over the head, without dodging or taking room.
		if (spot === 'walking') {
			const above: number = Math.round(subject.y * scale) - LABEL_STEP;
			const y: number = Math.max(0, Math.min(above, MAP_HEIGHT * scale - LABEL_HEIGHT));
			return { agentType, text, width, x, y };
		}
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

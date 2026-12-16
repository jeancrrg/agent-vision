import { beforeAll, describe, expect, it } from 'vitest';
import type { RosterEntry, RosterState } from '../../domain/team-roster';
import { texts } from '../texts';
import {
	placeLabels,
	type RobotLabel,
	type SceneState,
	type StateTag,
	type Tag,
} from './office-labels';
import {
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
	placeActors,
	type Actor,
	type Area,
} from './office-plan';

function actor(agentType: string, state: RosterState, lost: boolean = false): Actor {
	const [placed]: Actor[] = placeActors([{ agentType, state, lost }]);
	if (!placed) throw new Error(`no seat for ${agentType}`);
	return placed;
}

function crowd(count: number, state: RosterState, prefix: string): RosterEntry[] {
	return Array.from({ length: count }, (_value: unknown, index: number): RosterEntry => ({
		agentType: `${prefix}-${index}`,
		state,
		lost: state === 'no_signal',
	}));
}

function labelOf(labels: readonly RobotLabel[], agentType: string | null): RobotLabel {
	const label: RobotLabel | undefined = labels.find(
		(item: RobotLabel): boolean => item.agentType === agentType,
	);
	if (!label) throw new Error(`no label for ${String(agentType)}`);
	return label;
}

function boxesOf(label: RobotLabel): Area[] {
	return [
		...label.states.map(({ x, y, width }: StateTag): Area => ({ x, y, width, height: 16 })),
		{ x: label.name.x, y: label.name.y, width: label.name.width, height: 12 },
	];
}

function overlaps(first: Area, second: Area): boolean {
	return (
		first.x < second.x + second.width &&
		second.x < first.x + first.width &&
		first.y < second.y + second.height &&
		second.y < first.y + first.height
	);
}

function collisions(labels: readonly RobotLabel[]): string[] {
	const found: string[] = [];
	labels.forEach((first: RobotLabel, index: number): void => {
		for (const second of labels.slice(index + 1)) {
			const hit: boolean = boxesOf(first).some((box: Area): boolean =>
				boxesOf(second).some((other: Area): boolean => overlaps(box, other)),
			);
			if (hit) found.push(`${first.agentType} x ${second.agentType}`);
		}
	});
	return found;
}

const scales: readonly number[] = [1, 1.25, 1.5, 2];

describe('placeLabels', () => {
	it('should label only the orchestrator when there are no actors', () => {
		const labels: RobotLabel[] = placeLabels([], 2);

		expect(labels).toHaveLength(1);
		expect(labels[0]?.agentType).toBeNull();
		expect(labels[0]?.states).toEqual([]);
	});

	it('should put the orchestrator name right below its body', () => {
		const name: Tag = labelOf(placeLabels([], 2), null).name;

		expect(name.y).toBe((ORCHESTRATOR_SEAT.y + 36) * 2 + 1);
		expect(name.x + name.width / 2).toBe((ORCHESTRATOR_SEAT.x + 11) * 2);
	});

	it.each<[RosterState, boolean, SceneState[]]>([
		['running', false, ['active']],
		['running', true, ['active', 'noSignal']],
		['done', false, ['done']],
		['done', true, ['done', 'noSignal']],
		['never_called', false, ['neverCalled']],
		['no_signal', false, ['noSignal']],
		['no_signal', true, ['noSignal']],
	])(
		'should list the right states when the agent is %s and lost is %s',
		(state: RosterState, lost: boolean, expected: SceneState[]) => {
			const labels: RobotLabel[] = placeLabels([actor('alpha', state, lost)], 2);

			expect(
				labelOf(labels, 'alpha').states.map(({ state: own }: StateTag): SceneState => own),
			).toEqual(expected);
		},
	);

	it('should put the state above the head and the name below the feet when there is room', () => {
		const seated: Actor = { ...actor('alpha', 'running'), x: 157, y: 176 };
		const label: RobotLabel = labelOf(placeLabels([seated], 2), 'alpha');
		const tag: StateTag | undefined = label.states[0];

		expect(tag).toBeDefined();
		expect((tag?.y ?? 0) + 17).toBe(seated.y * 2 - 1);
		expect(label.name.y).toBe((seated.y + 36) * 2 + 1);
		expect(Math.abs(label.name.x + label.name.width / 2 - (seated.x + 10) * 2)).toBeLessThan(1);
	});

	it('should stack the two states without overlapping when the agent is active and lost', () => {
		const seated: Actor = { ...actor('alpha', 'running', true), x: 157, y: 176 };
		const [first, second]: StateTag[] = labelOf(placeLabels([seated], 2), 'alpha').states;

		expect((second?.y ?? 0) - (first?.y ?? 0)).toBe(17);
	});

	it.each<[SceneState, RosterState]>([
		['active', 'running'],
		['done', 'done'],
		['noSignal', 'no_signal'],
		['neverCalled', 'never_called'],
	])(
		'should size the %s tag from the length of its text',
		(state: SceneState, own: RosterState) => {
			const tag: StateTag | undefined = labelOf(
				placeLabels([actor('alpha', own)], 2),
				'alpha',
			).states[0];

			expect(tag?.width).toBe(28 + texts.live.sceneStates[state].length * 6);
		},
	);

	it('should size the name from the length of the agent name', () => {
		expect(labelOf(placeLabels([actor('alpha', 'done')], 2), 'alpha').name.width).toBe(43);
	});

	it('should cap the name width when the agent name is very long', () => {
		const name: string = 'a-very-long-agent-name-that-does-not-fit-anywhere';

		expect(labelOf(placeLabels([actor(name, 'done')], 2), name).name.width).toBe(116);
	});

	describe.each(scales)('with a full office at scale %f', (scale: number) => {
		let labels: RobotLabel[] = [];

		beforeAll((): void => {
			labels = placeLabels(
				placeActors([
					...crowd(9, 'running', 'work'),
					...crowd(10, 'done', 'rest'),
					...crowd(2, 'no_signal', 'lost'),
				]),
				scale,
			);
		}, 60000);

		it('should keep every label inside the map', () => {
			const outside: Area[] = labels
				.flatMap(boxesOf)
				.filter(
					(box: Area): boolean =>
						box.x < 0 ||
						box.y < 0 ||
						box.x + box.width > MAP_WIDTH * scale ||
						box.y + box.height > MAP_HEIGHT * scale,
				);

			expect(outside).toEqual([]);
		});

		it('should label every actor without collisions', () => {
			expect(labels).toHaveLength(22);
			expect(collisions(labels)).toEqual([]);
		});
	});

	it('should move the second label away when two actors share the same spot', () => {
		const first: Actor = { ...actor('alpha', 'done'), x: 200, y: 150 };
		const second: Actor = { ...actor('beta', 'done'), x: 200, y: 150 };

		expect(collisions(placeLabels([first, second], 2))).toEqual([]);
	});

	it('should pull the label inside the map when the actor is at the top left corner', () => {
		const corner: Actor = { ...actor('alpha', 'running'), x: 0, y: 0 };
		const boxes: Area[] = boxesOf(labelOf(placeLabels([corner], 1), 'alpha'));

		for (const box of boxes) {
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.y).toBeGreaterThanOrEqual(0);
		}
	});

	it('should return the same positions when called twice with the same actors', () => {
		const actors: Actor[] = placeActors(crowd(6, 'running', 'work'));

		expect(placeLabels(actors, 1)).toEqual(placeLabels(actors, 1));
	});
});

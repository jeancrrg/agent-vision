import { describe, expect, it } from 'vitest';
import type { RosterEntry, RosterState } from '../../domain/team-roster';
import {
	chairArea,
	fitScale,
	floorBesideChair,
	placeActors,
	type Actor,
	type Point,
	type Pose,
} from './office-plan';

function entry(agentType: string, state: RosterState, lost: boolean = false): RosterEntry {
	return { agentType, state, lost };
}

function crowd(count: number, state: RosterState, prefix: string = state): RosterEntry[] {
	return Array.from({ length: count }, (_value: unknown, index: number): RosterEntry =>
		entry(`${prefix}-${index}`, state),
	);
}

function seatOf(actors: readonly Actor[], agentType: string): Point | undefined {
	const actor: Actor | undefined = actors.find(
		(item: Actor): boolean => item.agentType === agentType,
	);
	return actor && { x: actor.x, y: actor.y };
}

const bays: readonly Point[] = [76, 176, 276].flatMap((y: number): Point[] =>
	[51, 157, 263].map((x: number): Point => ({ x, y })),
);

describe('fitScale', () => {
	it.each([
		[1100, 700, 2],
		[2000, 1400, 2],
		[1099, 700, 1.5],
		[1100, 699, 1.5],
		[825, 525, 1.5],
		[824, 525, 1.25],
		[825, 524, 1.25],
		[687.5, 437.5, 1.25],
		[687, 437.5, 1],
		[687.5, 437, 1],
		[550, 350, 1],
		[549, 350, 1],
		[0, 0, 1],
		[5000, 360, 1],
		[560, 5000, 1],
	])(
		'should pick the scale for a %f x %f stage as %f',
		(width: number, height: number, expected: number) => {
			expect(fitScale(width, height)).toBe(expected);
		},
	);
});

describe('chairArea', () => {
	it('should offset the chair from the seat', () => {
		expect(chairArea({ x: 51, y: 76 })).toEqual({ x: 51, y: 81, width: 21, height: 22 });
	});
});

describe('floorBesideChair', () => {
	it('should sample the floor right below the chair', () => {
		expect(floorBesideChair({ x: 51, y: 81, width: 21, height: 22 })).toEqual({
			x: 51,
			y: 103,
		});
	});
});

describe('placeActors', () => {
	it('should return no actors when the team is empty', () => {
		expect(placeActors([])).toEqual([]);
	});

	it.each<[RosterState, Pose]>([
		['running', 'seated'],
		['no_signal', 'off'],
		['done', 'standing'],
		['never_called', 'standing'],
	])('should use the right pose when the state is %s', (state: RosterState, pose: Pose) => {
		expect(placeActors([entry('alpha', state)])).toEqual([
			expect.objectContaining({ agentType: 'alpha', state, pose }),
		]);
	});

	it('should seat a running agent at the first bay', () => {
		expect(seatOf(placeActors([entry('alpha', 'running')]), 'alpha')).toEqual(bays[0]);
	});

	it.each(['done', 'never_called'] as const)(
		'should put the agent in the lounge when the state is %s',
		(state: RosterState) => {
			expect(seatOf(placeActors([entry('alpha', state)]), 'alpha')).toEqual({
				x: 420,
				y: 200,
			});
		},
	);

	it('should carry the lost flag to the actor', () => {
		expect(placeActors([entry('alpha', 'running', true)])[0]?.lost).toBe(true);
		expect(placeActors([entry('alpha', 'running', false)])[0]?.lost).toBe(false);
	});

	it('should give each running agent the bay that matches its position in the team', () => {
		const actors: Actor[] = placeActors([
			entry('a', 'never_called'),
			entry('b', 'running'),
			entry('c', 'done'),
			entry('d', 'running'),
		]);

		expect(seatOf(actors, 'b')).toEqual(bays[1]);
		expect(seatOf(actors, 'd')).toEqual(bays[3]);
	});

	it('should keep the bay of a running agent when a teammate changes state', () => {
		const before: Actor[] = placeActors([entry('a', 'running'), entry('b', 'running')]);
		const after: Actor[] = placeActors([entry('a', 'done'), entry('b', 'running')]);

		expect(seatOf(after, 'b')).toEqual(seatOf(before, 'b'));
	});

	it('should give priority to the owner of a bay over an agent beyond the ninth position', () => {
		const team: RosterEntry[] = [
			entry('owner-0', 'running'),
			...crowd(8, 'never_called'),
			entry('late', 'running'),
		];

		const actors: Actor[] = placeActors(team);

		expect(seatOf(actors, 'owner-0')).toEqual(bays[0]);
		expect(seatOf(actors, 'late')).toEqual(bays[1]);
	});

	it('should assign home bays before spare ones when the late agent is listed among owners', () => {
		const team: RosterEntry[] = [...crowd(9, 'running'), entry('late', 'running')];
		team[4] = entry('idle', 'done');

		const actors: Actor[] = placeActors(team);

		expect(seatOf(actors, 'late')).toEqual(bays[4]);
		expect(seatOf(actors, 'running-8')).toEqual(bays[8]);
	});

	it('should seat nine running agents at nine distinct bays', () => {
		const actors: Actor[] = placeActors(crowd(9, 'running'));

		expect(actors.map(({ x, y }: Actor): Point => ({ x, y }))).toEqual(bays);
	});

	it.each([10, 25])(
		'should draw at most nine seated robots when %i are running',
		(count: number) => {
			const actors: Actor[] = placeActors(crowd(count, 'running'));

			expect(actors).toHaveLength(9);
			expect(actors.map(({ agentType }: Actor): string => agentType)).toEqual(
				crowd(9, 'running').map(({ agentType }: RosterEntry): string => agentType),
			);
		},
	);

	it.each([11, 30])(
		'should draw at most ten robots in the lounge when %i are idle',
		(count: number) => {
			const actors: Actor[] = placeActors(crowd(count, 'never_called'));

			expect(actors).toHaveLength(10);
			expect(new Set(actors.map(({ x, y }: Actor): string => `${x}:${y}`)).size).toBe(10);
			expect(seatOf(actors, 'never_called-10')).toBeUndefined();
		},
	);

	it('should share the lounge seats between finished and never called agents in team order', () => {
		const actors: Actor[] = placeActors([...crowd(6, 'done'), ...crowd(6, 'never_called')]);

		expect(actors).toHaveLength(10);
		expect(seatOf(actors, 'never_called-3')).toBeDefined();
		expect(seatOf(actors, 'never_called-4')).toBeUndefined();
	});

	it('should center the robot in the charging nook when only one has no signal', () => {
		expect(seatOf(placeActors([entry('a', 'no_signal')]), 'a')).toEqual({ x: 352, y: 297 });
	});

	it('should place two robots side by side when two have no signal', () => {
		const actors: Actor[] = placeActors(crowd(2, 'no_signal'));

		expect(seatOf(actors, 'no_signal-0')).toEqual({ x: 342, y: 297 });
		expect(seatOf(actors, 'no_signal-1')).toEqual({ x: 363, y: 297 });
	});

	it.each([3, 8])(
		'should draw at most two robots in the charging nook when %i have no signal',
		(count: number) => {
			const actors: Actor[] = placeActors(crowd(count, 'no_signal'));

			expect(actors.map(({ agentType }: Actor): string => agentType)).toEqual([
				'no_signal-0',
				'no_signal-1',
			]);
		},
	);

	it('should draw twenty one robots when every area is over its limit', () => {
		const actors: Actor[] = placeActors([
			...crowd(15, 'running'),
			...crowd(15, 'done'),
			...crowd(5, 'no_signal'),
		]);

		expect(actors).toHaveLength(21);
	});

	it('should order the actors from back to front', () => {
		const actors: Actor[] = placeActors([
			...crowd(3, 'no_signal'),
			...crowd(10, 'done'),
			...crowd(9, 'running'),
		]);
		const rows: number[] = actors.map(({ y }: Actor): number => y);

		expect(rows).toEqual(
			[...rows].sort((first: number, second: number): number => first - second),
		);
	});

	it('should return the same placement when called twice with the same team', () => {
		const team: RosterEntry[] = [...crowd(5, 'running'), ...crowd(4, 'done')];

		expect(placeActors(team)).toEqual(placeActors(team));
	});
});

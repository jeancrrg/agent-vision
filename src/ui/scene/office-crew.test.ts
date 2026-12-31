import { describe, expect, it } from 'vitest';
import type { AgentCall, CallStatus, Session } from '../../domain/session';
import {
	advanceCrew,
	crewActors,
	crewMoving,
	openCrew,
	syncCrew,
	type Crew,
	type Member,
} from './office-crew';
import type { Actor, Facing, Point, Spot } from './office-plan';

const TICK_MS: number = 20;
// Sprite corners of the places the criteria name.
const LEFT_CHAIR: Point = { x: 386, y: 115 };
const RIGHT_CHAIR: Point = { x: 450, y: 115 };
const FIRST_IN_LINE: Point = { x: 355, y: 146 };
const SECOND_IN_LINE: Point = { x: 379, y: 146 };
const FIRST_REST_PLACE: Point = { x: 410, y: 196 };
// Seat of each bay, row by row. The agent of each position in the team owns the bay of that position.
const BAY_CORNERS: readonly Point[] = [72, 172, 272].flatMap((y: number): Point[] =>
	[50, 156, 262].map((x: number): Point => ({ x, y })),
);
// At 80 px/s one pixel takes 12.5 ms, so every turn of a route falls on a sample.
const PIXEL_MS: number = 12.5;

function call(
	agentType: string,
	status: CallStatus = 'running',
	id: string = agentType,
	second: number = 0,
): AgentCall {
	return {
		id,
		agentType,
		callerId: null,
		status,
		startedAt: new Date(Date.UTC(2026, 0, 1, 10, 0, second)).toISOString(),
	};
}

function session(calls: AgentCall[], overrides: Partial<Session> = {}): Session {
	return {
		id: 'session-1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:00:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		...overrides,
	};
}

function calls(names: readonly string[], status: CallStatus = 'running'): AgentCall[] {
	return names.map((name: string, index: number): AgentCall => call(name, status, name, index));
}

function team(count: number): string[] {
	return Array.from({ length: count }, (_: unknown, index: number): string => `agent-${index}`);
}

// The screen is open and empty when the calls arrive.
function start(list: AgentCall[]): Crew {
	return syncCrew(openCrew(session([])), session(list));
}

function sync(crew: Crew, list: AgentCall[]): Crew {
	return syncCrew(crew, session(list));
}

function actor(crew: Crew, name: string): Actor | undefined {
	return crewActors(crew).find((item: Actor): boolean => item.agentType === name);
}

function member(crew: Crew, name: string): Member {
	const found: Member | undefined = crew.members.find(
		(item: Member): boolean => item.agentType === name,
	);
	if (!found) throw new Error(`no member ${name}`);
	return found;
}

function spotOf(crew: Crew, name: string): Spot | undefined {
	return actor(crew, name)?.spot;
}

function until(
	crew: Crew,
	done: (current: Crew) => boolean,
	watch?: (current: Crew) => void,
): Crew {
	let current: Crew = crew;
	for (let tick: number = 0; tick < 3000; tick += 1) {
		watch?.(current);
		if (done(current)) return current;
		current = advanceCrew(current, TICK_MS);
	}
	throw new Error('never happened');
}

function untilSpot(crew: Crew, name: string, spot: Spot): Crew {
	return until(crew, (current: Crew): boolean => spotOf(current, name) === spot);
}

// Every place the robot went through, without repeating the one it stayed at.
function journey(crew: Crew, name: string, ms: number): Spot[] {
	const seen: Spot[] = [];
	let current: Crew = crew;
	for (let time: number = 0; time <= ms; time += TICK_MS) {
		const spot: Spot | undefined = spotOf(current, name);
		if (spot && seen.at(-1) !== spot) seen.push(spot);
		current = advanceCrew(current, TICK_MS);
	}
	return seen;
}

function visitors(crew: Crew): Actor[] {
	return crewActors(crew).filter(({ spot }: Actor): boolean => spot === 'visitor');
}

function corner(crew: Crew, name: string): { x: number; y: number } | undefined {
	const found: Actor | undefined = actor(crew, name);
	return found && { x: found.x, y: found.y };
}

describe('the way of a called robot', () => {
	it('should show up in the rest room and walk through places in between when first called', () => {
		const crew: Crew = start([call('alpha')]);

		expect(corner(crew, 'alpha')).toEqual(FIRST_REST_PLACE);
		expect(actor(crew, 'alpha')).toMatchObject({ spot: 'walking', pose: 'standing' });
		expect(actor(crew, 'alpha')?.walk).toEqual({ facing: 'right', step: 0 });
		expect(corner(advanceCrew(crew, 500), 'alpha')).toEqual({ x: 419, y: 165 });
		expect(actor(advanceCrew(crew, 500), 'alpha')?.walk?.facing).toBe('up');
		expect(crewMoving(crew)).toBe(true);
	});

	it('should go to the left chair, the bay and back to the rest room when the call ends', () => {
		let crew: Crew = start([call('alpha')]);
		const before: Spot[] = journey(crew, 'alpha', 15000);
		crew = sync(advanceCrew(crew, 15000), [call('alpha', 'done')]);
		const after: Spot[] = journey(crew, 'alpha', 15000);

		expect(before).toEqual(['walking', 'visitor', 'walking', 'bay']);
		expect(after).toEqual(['walking', 'rest']);
		expect(corner(advanceCrew(crew, 15000), 'alpha')).toEqual(FIRST_REST_PLACE);
		expect(actor(advanceCrew(crew, 15000), 'alpha')?.pose).toBe('standing');
	});

	it('should sit at the left chair for two seconds when it is the only one', () => {
		const seated: Crew = advanceCrew(start([call('alpha')]), 1537.5);

		expect(actor(seated, 'alpha')).toMatchObject({
			...LEFT_CHAIR,
			spot: 'visitor',
			pose: 'seated',
		});
		expect(spotOf(advanceCrew(seated, 1999), 'alpha')).toBe('visitor');
		expect(spotOf(advanceCrew(seated, 2001), 'alpha')).toBe('walking');
	});

	it('should walk the whole way when the call arrives already finished', () => {
		const crew: Crew = start([call('alpha', 'done')]);

		expect(journey(crew, 'alpha', 20000)).toEqual([
			'walking',
			'visitor',
			'walking',
			'bay',
			'walking',
			'rest',
		]);
	});

	it('should still sit three seconds at the bay when the call ends on the way to it', () => {
		const onTheWay: Crew = until(
			untilSpot(start([call('alpha')]), 'alpha', 'visitor'),
			(current: Crew): boolean => member(current, 'alpha').stage === 'toBay',
		);

		const arrived: Crew = untilSpot(sync(onTheWay, [call('alpha', 'done')]), 'alpha', 'bay');

		expect(spotOf(advanceCrew(arrived, 2900), 'alpha')).toBe('bay');
		expect(spotOf(advanceCrew(arrived, 3000), 'alpha')).toBe('walking');
		expect(spotOf(advanceCrew(arrived, 20000), 'alpha')).toBe('rest');
	});
});

describe('the bay', () => {
	it('should keep the robot seated while the call is in progress', () => {
		const crew: Crew = advanceCrew(start([call('alpha')]), 120000);

		expect(actor(crew, 'alpha')).toMatchObject({ spot: 'bay', pose: 'seated' });
		expect(crewMoving(crew)).toBe(false);
	});

	it('should keep the robot working when the session waits for a permission', () => {
		const list: AgentCall[] = [call('alpha')];
		const crew: Crew = syncCrew(
			advanceCrew(start(list), 20000),
			session(list, {
				waits: {
					approvals: [
						{
							kind: 'permission',
							agentId: 'alpha',
							since: '2026-01-01T10:00:00.000Z',
						},
					],
				},
			}),
		);

		expect(actor(advanceCrew(crew, 60000), 'alpha')?.spot).toBe('bay');
	});

	it('should hold the robot for three seconds when the call has just ended', () => {
		const arrived: Crew = untilSpot(start([call('alpha')]), 'alpha', 'bay');
		const since: number = member(arrived, 'alpha').stopped;
		const ended: Crew = sync(arrived, [call('alpha', 'done')]);

		expect(spotOf(advanceCrew(ended, 2999 - since), 'alpha')).toBe('bay');
		expect(spotOf(advanceCrew(ended, 3001 - since), 'alpha')).toBe('walking');
		expect(actor(advanceCrew(ended, 20000), 'alpha')).toMatchObject({
			...FIRST_REST_PLACE,
			spot: 'rest',
			pose: 'standing',
		});
	});

	it('should walk each robot step by step to its own bay when many are called', () => {
		const names: string[] = team(9);
		let crew: Crew = start(calls(names));
		const promised: (number | null)[] = names.map(
			(name: string): number | null => member(crew, name).bay,
		);
		const corners = (): (Point | undefined)[] =>
			names.map((name: string): Point | undefined => corner(crew, name));
		const jumps: string[] = [];

		// Advances one pixel of walking and notes whoever moved more than a step or aslant.
		function sample(time: number): void {
			const before: (Point | undefined)[] = corners();
			crew = advanceCrew(crew, PIXEL_MS);
			corners().forEach((after: Point | undefined, index: number): void => {
				const from: Point | undefined = before[index];
				const x: number = Math.abs((after?.x ?? NaN) - (from?.x ?? NaN));
				const y: number = Math.abs((after?.y ?? NaN) - (from?.y ?? NaN));
				const smooth: boolean = x + y <= 3 && (x === 0 || y === 0);
				if (!smooth) jumps.push(`${names[index]} at ${time}: ${x},${y}`);
			});
		}

		expect(new Set(promised).size).toBe(9);
		for (let time: number = 0; time < 45000; time += PIXEL_MS) {
			sample(time);
			names.forEach((name: string, index: number): void => {
				expect(member(crew, name).bay).toBe(promised[index]);
			});
		}

		expect(jumps).toEqual([]);
		expect(corners()).toEqual(BAY_CORNERS);
		expect(
			new Set(corners().map((place: Point | undefined): string => `${place?.x},${place?.y}`))
				.size,
		).toBe(9);
		expect(crewActors(crew).map(({ spot }: Actor): Spot => spot)).toEqual(
			names.map((): Spot => 'bay'),
		);

		crew = sync(crew, calls(names, 'done'));
		for (let time: number = 0; time < 20000; time += PIXEL_MS) sample(time);

		expect(jumps).toEqual([]);
		expect(crewActors(crew).map(({ spot }: Actor): Spot => spot)).toEqual(
			names.map((): Spot => 'rest'),
		);
	});

	it('should place each robot at its own bay when the screen opens with all working', () => {
		const names: string[] = team(9);

		const crew: Crew = openCrew(session(calls(names)));

		expect(names.map((name: string): Point | undefined => corner(crew, name))).toEqual(
			BAY_CORNERS,
		);
	});

	it('should give each returning robot its own place at the rest room', () => {
		const first: AgentCall = call('a');
		const second: AgentCall = call('b', 'running', 'b', 1);
		// The second is called after the first has left the place it will take.
		let crew: Crew = advanceCrew(start([first]), 1000);
		crew = advanceCrew(sync(crew, [first, second]), 20000);
		const ended: AgentCall[] = [call('a', 'done'), call('b', 'done', 'b', 1)];

		crew = advanceCrew(sync(crew, ended), 20000);

		expect(spotOf(crew, 'a')).toBe('rest');
		expect(spotOf(crew, 'b')).toBe('rest');
		expect(corner(crew, 'a')).not.toEqual(corner(crew, 'b'));
	});

	it('should alternate the step every 150 ms and face where it goes on the way back', () => {
		const seated: Crew = advanceCrew(start([call('alpha')]), 20000);
		let crew: Crew = until(
			sync(seated, [call('alpha', 'done')]),
			(current: Crew): boolean => spotOf(current, 'alpha') === 'walking',
		);
		const facings: Facing[] = [];
		const steps: (number | undefined)[] = [];

		// Sampled in the middle of each step, then finely enough to see every turn.
		let middle: Crew = advanceCrew(crew, 75);
		for (let index: number = 0; index < 20; index += 1) {
			steps.push(actor(middle, 'alpha')?.walk?.step);
			middle = advanceCrew(middle, 150);
		}
		while (spotOf(crew, 'alpha') === 'walking') {
			const facing: Facing | undefined = actor(crew, 'alpha')?.walk?.facing;
			if (facing && facings.at(-1) !== facing) facings.push(facing);
			crew = advanceCrew(crew, PIXEL_MS);
		}

		expect(steps).toEqual(
			Array.from({ length: 20 }, (_: unknown, index: number): number => index % 2),
		);
		expect(facings).toEqual(['down', 'right', 'down', 'right', 'down', 'right', 'up', 'left']);
	});
});

describe('the two chairs and the queue', () => {
	it('should seat two robots as each arrives, without a queue, when called together', () => {
		const crew: Crew = start(calls(['alpha', 'beta']));
		const first: Crew = advanceCrew(crew, 1600);
		const both: Crew = advanceCrew(crew, 2500);

		expect(crew.queue).toEqual([]);
		expect(spotOf(first, 'alpha')).toBe('visitor');
		expect(spotOf(first, 'beta')).toBe('walking');
		expect(corner(both, 'alpha')).toEqual(LEFT_CHAIR);
		expect(corner(both, 'beta')).toEqual(RIGHT_CHAIR);
		expect(visitors(both)).toHaveLength(2);
	});

	it('should line up the third and fourth with the third ahead when four are called', () => {
		const crew: Crew = advanceCrew(start(calls(['a', 'b', 'c', 'd'])), 3200);

		expect(crew.queue).toEqual(['c', 'd']);
		expect(actor(crew, 'c')).toMatchObject({
			...FIRST_IN_LINE,
			spot: 'queue',
			pose: 'standing',
			walk: { facing: 'up', step: 0 },
		});
		expect(actor(crew, 'd')).toMatchObject({ ...SECOND_IN_LINE, spot: 'queue' });
		expect(corner(crew, 'a')).toEqual(LEFT_CHAIR);
		expect(corner(crew, 'b')).toEqual(RIGHT_CHAIR);
	});

	it('should never sit more than two robots nor two on one chair when many are called', () => {
		let crew: Crew = start(calls(team(9)));

		for (let time: number = 0; time < 30000; time += TICK_MS) {
			const seated: number[] = visitors(crew).map(({ x }: Actor): number => x);
			expect(seated.length).toBeLessThanOrEqual(2);
			expect(new Set(seated).size).toBe(seated.length);
			const held: unknown[] = crew.members
				.map(({ chair }: Member): number | null => chair)
				.filter((chair: number | null): boolean => chair !== null);
			expect(new Set(held).size).toBe(held.length);
			crew = advanceCrew(crew, TICK_MS);
		}
	});

	it('should give the freed chair to the first in line when only one stands up', () => {
		const queued: Crew = advanceCrew(start(calls(['a', 'b', 'c', 'd'])), 3200);

		const next: Crew = advanceCrew(queued, 400);

		expect(member(next, 'c').chair).toBe(0);
		expect(next.queue).toEqual(['d']);
		expect(corner(next, 'b')).toEqual(RIGHT_CHAIR);
		expect(spotOf(next, 'b')).toBe('visitor');
		expect(corner(advanceCrew(next, 500), 'd')).toEqual(FIRST_IN_LINE);
		expect(corner(untilSpot(next, 'c', 'visitor'), 'c')).toEqual(LEFT_CHAIR);
	});

	it('should seat the first in line left and the second right when both chairs free at once', () => {
		const list: AgentCall[] = calls(['a', 'b', 'c', 'd']);
		const queued: Crew = advanceCrew(start(list), 3200);

		const freed: Crew = sync(queued, [
			call('a', 'no_signal', 'a', 0),
			call('b', 'no_signal', 'b', 1),
			...list.slice(2),
		]);

		expect(member(freed, 'c').chair).toBe(0);
		expect(member(freed, 'd').chair).toBe(1);
		expect(freed.queue).toEqual([]);
	});

	it('should keep its turn and then work and rest when the call ends in the queue', () => {
		const list: AgentCall[] = calls(['a', 'b', 'c']);
		const queued: Crew = advanceCrew(start(list), 3200);

		const ended: Crew = sync(queued, [...list.slice(0, 2), call('c', 'done', 'c', 2)]);

		expect(ended.queue).toEqual(['c']);
		expect(journey(ended, 'c', 30000)).toEqual([
			'queue',
			'walking',
			'visitor',
			'walking',
			'bay',
			'walking',
			'rest',
		]);
	});
});

describe('calling a robot that is already out', () => {
	const others: AgentCall[] = calls(['a', 'b']);
	const list: AgentCall[] = [...others, call('c', 'running', 'c', 2)];
	// The stage, and how long into it the new call arrives.
	const moments: [string, Member['stage'], number][] = [
		['on the way to the chair or the queue', 'heading', 500],
		['in the queue', 'queued', 0],
		['at the chair', 'briefing', 1000],
		['on the way to the bay', 'toBay', 0],
		['working', 'working', 0],
	];

	it.each(moments)(
		'should not add a robot nor restart it when it is %s',
		(_case: string, stage: Member['stage'], into: number) => {
			const reached: Crew = until(
				start(list),
				(current: Crew): boolean => member(current, 'c').stage === stage,
			);
			const crew: Crew = advanceCrew(reached, into);
			expect(member(crew, 'c').stage).toBe(stage);

			const again: Crew = sync(crew, [...list, call('c', 'running', 'c-2', 30)]);

			expect(again.members).toHaveLength(3);
			expect(again.queue).toEqual(crew.queue);
			expect(crewActors(again)).toEqual(crewActors(crew));
			for (const ms of [500, 3000, 20000]) {
				expect(crewActors(advanceCrew(again, ms))).toEqual(
					crewActors(advanceCrew(crew, ms)),
				);
			}
		},
	);

	it('should reach the rest room before leaving again when called on the way back', () => {
		let crew: Crew = sync(advanceCrew(start([call('alpha')]), 20000), [call('alpha', 'done')]);
		crew = advanceCrew(crew, 1000);
		crew = sync(crew, [call('alpha', 'done'), call('alpha', 'running', 'again', 40)]);

		expect(member(crew, 'alpha')).toMatchObject({ stage: 'returning', recalled: true });
		const back: Crew = until(
			crew,
			(current: Crew): boolean => member(current, 'alpha').stage !== 'returning',
		);
		expect(member(back, 'alpha').stage).toBe('heading');
		expect(corner(back, 'alpha')?.y).toBeGreaterThanOrEqual(FIRST_REST_PLACE.y - 2);
		expect(spotOf(advanceCrew(back, 30000), 'alpha')).toBe('bay');
	});

	it('should join the end of the queue when called back and no chair is free', () => {
		let crew: Crew = advanceCrew(start([call('alpha')]), 20000);
		crew = advanceCrew(sync(crew, [call('alpha', 'done')]), 1000);
		const recall: AgentCall[] = [call('alpha', 'done'), call('alpha', 'running', 'again', 40)];
		crew = sync(crew, recall);
		const home = (current: Crew): boolean => member(current, 'alpha').stage !== 'returning';
		let left: number = 0;
		while (!home(advanceCrew(crew, left))) left += TICK_MS;
		// The others are called one second before alpha gets home, so they hold both chairs.
		crew = sync(advanceCrew(crew, left - 1000), [...recall, ...calls(['b', 'c', 'd'])]);

		const back: Crew = until(crew, home);

		expect(back.queue.at(-1)).toBe('alpha');
		expect(member(back, 'alpha').chair).toBeNull();
	});
});

describe('a call that runs again under the same id', () => {
	const running: AgentCall = call('alpha');
	const done: AgentCall = call('alpha', 'done');

	function resting(): Crew {
		return openCrew(session([done]));
	}

	it('should leave the rest room when the finished call reopens', () => {
		const crew: Crew = sync(resting(), [running]);

		expect(member(crew, 'alpha')).toMatchObject({ stage: 'heading', bay: 0 });
		expect(journey(crew, 'alpha', 20000)).toEqual(['walking', 'visitor', 'walking', 'bay']);
	});

	it('should not leave twice when the same snapshot is read again', () => {
		const crew: Crew = advanceCrew(sync(resting(), [running]), 700);

		const again: Crew = sync(crew, [running]);

		expect(again).toEqual(crew);
	});

	it('should arrive and leave again when the call reopens on the way back', () => {
		let crew: Crew = sync(advanceCrew(start([running]), 20000), [done]);
		crew = sync(advanceCrew(crew, 1000), [running]);

		expect(member(crew, 'alpha')).toMatchObject({ stage: 'returning', recalled: true });
		expect(spotOf(advanceCrew(crew, 40000), 'alpha')).toBe('bay');
	});

	it('should leave when an older call of the same type reopens', () => {
		const newer: AgentCall = call('alpha', 'done', 'newer', 5);
		const crew: Crew = openCrew(session([done, newer]));

		expect(member(sync(crew, [running, newer]), 'alpha').stage).toBe('heading');
	});

	it('should leave when the robot gave up waiting for a bay and the call reopens', () => {
		const names: string[] = team(10);
		const list: AgentCall[] = calls(names);
		const ended: AgentCall[] = [...list.slice(0, 9), call('agent-9', 'done', 'agent-9', 9)];
		let crew: Crew = sync(sync(openCrew(session([])), list), ended);
		expect(crew.standby).toEqual([]);

		crew = sync(crew, list);

		expect(crew.standby).toEqual(['agent-9']);
		crew = sync(crew, [call('agent-0', 'done', 'agent-0', 0), ...list.slice(1)]);
		expect(
			until(crew, (current: Crew): boolean => member(current, 'agent-9').stage === 'heading'),
		).toBeDefined();
	});

	it('should walk nowhere when the screen opens with the call already reopened', () => {
		const crew: Crew = openCrew(session([running]));

		expect(spotOf(crew, 'alpha')).toBe('bay');
		expect(crewMoving(crew)).toBe(false);
	});
});

describe('a robot without signal', () => {
	const list: AgentCall[] = calls(['a', 'b', 'c']);
	const lost: AgentCall[] = [...list.slice(0, 2), call('c', 'no_signal', 'c', 2)];
	const stages: Member['stage'][] = [
		'heading',
		'queued',
		'briefing',
		'toBay',
		'working',
		'returning',
	];

	it.each(stages)(
		'should show up off at the charging nook and free everything when it was %s',
		(stage: Member['stage']) => {
			const ended: AgentCall[] = [...list.slice(0, 2), call('c', 'done', 'c', 2)];
			let crew: Crew = start(list);
			if (stage === 'returning') crew = sync(advanceCrew(crew, 30000), ended);
			crew = until(crew, (current: Crew): boolean => member(current, 'c').stage === stage);

			const off: Crew = sync(crew, lost);

			expect(actor(off, 'c')).toMatchObject({
				x: 365,
				y: 303,
				pose: 'off',
				spot: 'charging',
			});
			expect(member(off, 'c')).toMatchObject({ bay: null, chair: null });
			expect(off.queue).not.toContain('c');
		},
	);

	it('should let the next in line move on when the one at the chair loses signal', () => {
		const queued: Crew = advanceCrew(start(list), 3200);

		const off: Crew = sync(queued, [call('a', 'no_signal', 'a', 0), ...list.slice(1)]);

		expect(member(off, 'c').chair).toBe(0);
		expect(off.queue).toEqual([]);
	});
});

describe('the tenth agent with nine bays taken', () => {
	const names: string[] = team(10);
	const nine: AgentCall[] = calls(names.slice(0, 9));
	const tenth: AgentCall = call('agent-9', 'running', 'tenth', 9);

	it('should not be drawn nor queued when it was never in the scene', () => {
		const crew: Crew = advanceCrew(start([...nine, tenth]), 30000);

		expect(actor(crew, 'agent-9')).toBeUndefined();
		expect(crew.members.length - crewActors(crew).length).toBe(1);
		expect(crew.standby).toEqual(['agent-9']);
		expect(crew.queue).toEqual([]);
	});

	it('should wait in sight at the rest room when it was already there', () => {
		const before: AgentCall = call('agent-9', 'done', 'old', 9);
		const resting: Crew = openCrew(session([before]));

		const crew: Crew = advanceCrew(sync(resting, [before, ...nine, tenth]), 30000);

		expect(actor(crew, 'agent-9')).toMatchObject({ spot: 'rest', pose: 'standing' });
		expect(crewActors(crew)).toHaveLength(10);
		expect(crew.standby).toEqual(['agent-9']);
		expect(crew.queue).not.toContain('agent-9');
	});

	it('should set off when a bay is freed and its call is still in progress', () => {
		const crew: Crew = advanceCrew(start([...nine, tenth]), 30000);

		const freed: Crew = sync(crew, [
			call('agent-0', 'done', 'agent-0', 0),
			...nine.slice(1),
			tenth,
		]);
		const leaving: Crew = until(
			freed,
			(current: Crew): boolean => member(current, 'agent-9').stage !== 'out',
		);

		expect(member(leaving, 'agent-9')).toMatchObject({ stage: 'heading', bay: 0 });
		expect(spotOf(advanceCrew(leaving, 30000), 'agent-9')).toBe('bay');
	});
});

describe('the session', () => {
	const list: AgentCall[] = [
		call('a'),
		call('b', 'done', 'b', 1),
		call('c', 'no_signal', 'c', 2),
	];

	it('should place everyone with no one walking when the screen opens', () => {
		const crew: Crew = openCrew(session(list));

		expect(spotOf(crew, 'a')).toBe('bay');
		expect(spotOf(crew, 'b')).toBe('rest');
		expect(spotOf(crew, 'c')).toBe('charging');
		expect(crew.queue).toEqual([]);
		expect(crewMoving(crew)).toBe(false);
	});

	it('should carry nothing over when another session is shown', () => {
		const walking: Crew = start(calls(['a', 'b', 'c']));
		const other: Session = session([call('z')], { id: 'session-2' });

		const crew: Crew = syncCrew(walking, other);

		expect(crew).toEqual(openCrew(other));
		expect(crew.queue).toEqual([]);
	});

	it('should empty the scene at once when the session ends on the way', () => {
		const walking: Crew = advanceCrew(start(calls(['a', 'b', 'c'])), 800);

		const crew: Crew = syncCrew(walking, session(calls(['a', 'b', 'c']), { status: 'ended' }));

		expect(crewActors(crew)).toEqual([]);
		expect(crewMoving(crew)).toBe(false);
	});

	it('should not restart the way when the same data arrives again', () => {
		const calling: AgentCall[] = calls(['a', 'b', 'c']);
		const walking: Crew = advanceCrew(start(calling), 800);

		const same: Crew = syncCrew(
			walking,
			session(calling.map((item: AgentCall) => ({ ...item }))),
		);

		expect(same).toEqual(walking);
		expect(crewActors(advanceCrew(same, 900))).toEqual(crewActors(advanceCrew(walking, 900)));
	});
});

describe('the time', () => {
	it.each([7, 16.67, 100, 999])(
		'should lead to the same scene when it is sliced every %f ms',
		(slice: number) => {
			const crew: Crew = start(calls(['a', 'b', 'c', 'd']));
			let sliced: Crew = crew;
			let left: number = 9000;
			while (left > 0) {
				sliced = advanceCrew(sliced, Math.min(slice, left));
				left -= slice;
			}

			expect(crewActors(sliced)).toEqual(crewActors(advanceCrew(crew, 9000)));
		},
	);
});

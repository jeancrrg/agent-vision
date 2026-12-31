import { describe, expect, it } from 'vitest';
import { placeLabels, type NameLabel } from './office-labels';
import type { Actor, Pose, Spot } from './office-plan';

function actor(agentType: string, spot: Spot, pose: Pose, x: number, y: number): Actor {
	return { agentType, spot, pose, x, y, state: 'running', lost: false };
}

function labelOf(labels: readonly NameLabel[], name: string): NameLabel {
	const found: NameLabel | undefined = labels.find(
		({ agentType }: NameLabel): boolean => agentType === name,
	);
	if (!found) throw new Error(`no label ${name}`);
	return found;
}

function overlapping(labels: readonly NameLabel[]): [string, string][] {
	return labels.flatMap((first: NameLabel, index: number): [string, string][] =>
		labels
			.slice(index + 1)
			.filter(
				(second: NameLabel): boolean =>
					first.x < second.x + second.width &&
					second.x < first.x + first.width &&
					first.y < second.y + 12 &&
					second.y < first.y + 12,
			)
			.map((second: NameLabel): [string, string] => [first.text, second.text]),
	);
}

describe('placeLabels', () => {
	it.each([1, 2])(
		'should keep the name over the head of a walking robot as it moves, at %i',
		(scale: number) => {
			const before: NameLabel = labelOf(
				placeLabels([actor('alpha', 'walking', 'standing', 410, 196)], scale, 'lead'),
				'alpha',
			);
			const after: NameLabel = labelOf(
				placeLabels([actor('alpha', 'walking', 'standing', 420, 150)], scale, 'lead'),
				'alpha',
			);

			expect(before.y).toBe(196 * scale - 13);
			expect(after.y).toBe(150 * scale - 13);
			expect(after.x - before.x).toBe(10 * scale);
		},
	);

	it.each<[string, number, number]>([
		['left and top', 0, 0],
		['right and bottom', 540, 340],
	])(
		'should keep the name inside the map when the robot walks by the %s edge',
		(_case: string, x: number, y: number) => {
			const label: NameLabel = labelOf(
				placeLabels([actor('a-very-long-name', 'walking', 'standing', x, y)], 1, 'lead'),
				'a-very-long-name',
			);

			expect(label.x).toBeGreaterThanOrEqual(0);
			expect(label.x + label.width).toBeLessThanOrEqual(550);
			expect(label.y).toBeGreaterThanOrEqual(0);
			expect(label.y + 12).toBeLessThanOrEqual(350);
		},
	);

	it('should draw the walking names last without moving the others away', () => {
		const resting: Actor = actor('rests', 'rest', 'standing', 410, 196);
		const alone: NameLabel = labelOf(placeLabels([resting], 1, 'lead'), 'rests');

		const labels: NameLabel[] = placeLabels(
			[actor('walks', 'walking', 'standing', 410, 196), resting],
			1,
			'lead',
		);

		expect(labels.at(-1)?.agentType).toBe('walks');
		expect(labelOf(labels, 'rests')).toEqual(alone);
	});

	it.each([1, 1.25, 1.5, 2])(
		'should keep three names apart and by their robots when two sit and one waits, at %f',
		(scale: number) => {
			const robots: Actor[] = [
				actor('frontend-agent', 'visitor', 'seated', 386, 115),
				actor('backend-agent', 'visitor', 'seated', 450, 115),
				actor('quality-agent', 'queue', 'standing', 355, 146),
			];

			const labels: NameLabel[] = placeLabels(robots, scale, 'tech-lead-agent');

			expect(labels).toHaveLength(4);
			expect(overlapping(labels)).toEqual([]);
			for (const { agentType, x, y, width } of labels.slice(1)) {
				const robot: Actor = robots.find(
					(item: Actor): boolean => item.agentType === agentType,
				)!;
				const centre: number = (robot.x + 11) * scale;
				expect(Math.abs(x + width / 2 - centre)).toBeLessThanOrEqual(1);
				expect(y).toBeGreaterThanOrEqual(Math.round(robot.y * scale) - 40);
				expect(y).toBeLessThanOrEqual(Math.round((robot.y + 38) * scale) + 14);
			}
			const waiting: NameLabel = labelOf(labels, 'quality-agent');
			expect(waiting.y).toBeGreaterThanOrEqual((146 + 36) * scale);
		},
	);

	it('should try every place above a visitor before going under the chair', () => {
		const labels: NameLabel[] = placeLabels(
			[
				actor('frontend-agent', 'visitor', 'seated', 386, 115),
				actor('backend-agent', 'visitor', 'seated', 450, 115),
			],
			1,
			'lead',
		);

		for (const name of ['frontend-agent', 'backend-agent']) {
			expect(labelOf(labels, name).y).toBeLessThan(115);
		}
		expect(overlapping(labels)).toEqual([]);
	});
});

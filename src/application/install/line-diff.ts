import type { DiffLine } from './types';

function toLines(text: string | null): string[] {
	if (text === null || text === '') return [];
	const lines: string[] = text.split(/\r?\n/);
	if (lines.at(-1) === '') lines.pop();
	return lines;
}

function commonLengths(before: string[], after: string[]): Uint32Array[] {
	const lengths: Uint32Array[] = Array.from(
		{ length: before.length + 1 },
		(): Uint32Array => new Uint32Array(after.length + 1),
	);
	for (let i: number = before.length - 1; i >= 0; i -= 1) {
		for (let j: number = after.length - 1; j >= 0; j -= 1) {
			lengths[i]![j] =
				before[i] === after[j]
					? lengths[i + 1]![j + 1]! + 1
					: Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
		}
	}
	return lengths;
}

export function diffLines(before: string | null, after: string): DiffLine[] {
	const previous: string[] = toLines(before);
	const next: string[] = toLines(after);
	const lengths: Uint32Array[] = commonLengths(previous, next);
	const diff: DiffLine[] = [];
	let i: number = 0;
	let j: number = 0;
	while (i < previous.length || j < next.length) {
		const removed: string | undefined = previous[i];
		const added: string | undefined = next[j];
		if (removed !== undefined && removed === added) {
			diff.push({ kind: 'context', text: removed });
			i += 1;
			j += 1;
		} else if (
			removed !== undefined &&
			(added === undefined || lengths[i + 1]![j]! >= lengths[i]![j + 1]!)
		) {
			diff.push({ kind: 'removed', text: removed });
			i += 1;
		} else if (added !== undefined) {
			diff.push({ kind: 'added', text: added });
			j += 1;
		}
	}
	return diff;
}

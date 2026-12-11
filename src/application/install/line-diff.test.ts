import { describe, expect, it } from 'vitest';
import { diffLines } from './line-diff';

describe('diffLines', (): void => {
	it('should mark only the added lines', (): void => {
		expect(diffLines('a\nc\n', 'a\nb\nc\n')).toEqual([
			{ kind: 'context', text: 'a' },
			{ kind: 'added', text: 'b' },
			{ kind: 'context', text: 'c' },
		]);
	});

	it('should mark the removed lines', (): void => {
		expect(diffLines('a\r\nb\r\nc', 'a\r\nc')).toEqual([
			{ kind: 'context', text: 'a' },
			{ kind: 'removed', text: 'b' },
			{ kind: 'context', text: 'c' },
		]);
	});

	it('should mark every line as added when the file does not exist', (): void => {
		expect(diffLines(null, 'a\n')).toEqual([{ kind: 'added', text: 'a' }]);
	});
});

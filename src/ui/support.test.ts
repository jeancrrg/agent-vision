import { describe, expect, it } from 'vitest';
import { hasDirectoryPicker, isDemoMode } from './support';

describe('hasDirectoryPicker', () => {
	it('should return true when showDirectoryPicker exists', () => {
		expect(hasDirectoryPicker({ showDirectoryPicker: () => undefined })).toBe(true);
	});

	it('should return false when the function is missing', () => {
		expect(hasDirectoryPicker({})).toBe(false);
		expect(hasDirectoryPicker({ showDirectoryPicker: undefined })).toBe(false);
	});
});

describe('isDemoMode', () => {
	it.each([
		['?demo=1', true],
		['?x=y&demo=1', true],
		['', false],
		['?demo=0', false],
		['?demo', false],
	])('should resolve demo mode for query "%s" as %s', (search: string, expected: boolean) => {
		expect(isDemoMode(search)).toBe(expected);
	});
});

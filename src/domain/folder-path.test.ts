import { describe, expect, it } from 'vitest';
import { assertFolderPath } from './folder-path';

describe('assertFolderPath', () => {
	it.each(['a', 'agents/alpha.md', '.gitignore', 'agent-vision/..hidden', 'a/b/c'])(
		'should return the path unchanged when it is relative: %s',
		(path: string) => {
			expect(assertFolderPath(path)).toBe(path);
		},
	);

	it.each([
		'',
		'.',
		'..',
		'../x',
		'a/../b',
		'a/..',
		'./a',
		'a/./b',
		'/etc/passwd',
		'/',
		'a/',
		'a//b',
		'a\\b',
		'..\\x',
		'C:\\temp\\x',
		'\\\\server\\share',
	])('should reject the path when it escapes or is malformed: "%s"', (path: string) => {
		expect(() => assertFolderPath(path)).toThrow(`Caminho inválido: "${path}"`);
	});
});

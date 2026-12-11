import { describe, expect, it } from 'vitest';
import { resumeHash } from './support';

describe('resumeHash', () => {
	it.each(['', '#', '#/'])(
		'should point to the last project when the address is the root "%s"',
		(hash: string) => {
			expect(resumeHash(hash, 'p1')).toBe('#/p/p1/monitoramento');
		},
	);

	it('should encode the project id', () => {
		expect(resumeHash('', 'a/b c')).toBe('#/p/a%2Fb%20c/monitoramento');
	});

	it.each(['', '#', '#/'])(
		'should keep the address "%s" when there is no last project',
		(hash: string) => {
			expect(resumeHash(hash, null)).toBeNull();
		},
	);

	it.each(['#/p/p2/time', '#/p/p1/monitoramento', '#/nao-existe', '#//'])(
		'should keep the address "%s" when it is not the root',
		(hash: string) => {
			expect(resumeHash(hash, 'p1')).toBeNull();
		},
	);
});

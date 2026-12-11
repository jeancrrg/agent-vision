import { describe, expect, it } from 'vitest';
import { COLLECTOR_VERSION, CONTRACT_VERSION } from './';

describe('CONTRACT_VERSION', () => {
	it('should expose major version 1', () => {
		expect(CONTRACT_VERSION).toBe(1);
	});
});

describe('COLLECTOR_VERSION', (): void => {
	it('should expose the first installable version', (): void => {
		expect(COLLECTOR_VERSION).toBe('1.0.0');
	});
});

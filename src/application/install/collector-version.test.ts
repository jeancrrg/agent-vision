import { describe, expect, it } from 'vitest';
import { compareVersions, readCollectorVersion } from './collector-version';

describe('collector-version', (): void => {
	it('should read the version from the first line when it ends with LF or CRLF', (): void => {
		expect(readCollectorVersion('// agent-vision collector 1.2.3\nx();\n')).toBe('1.2.3');
		expect(readCollectorVersion('// agent-vision collector 10.0.0\r\nx();\r\n')).toBe('10.0.0');
	});

	it('should read the version when the first line starts with a byte order mark', (): void => {
		expect(readCollectorVersion('\uFEFF// agent-vision collector 1.2.3\n')).toBe('1.2.3');
		expect(readCollectorVersion(' \uFEFF// agent-vision collector 1.2.3\n')).toBeNull();
	});

	it('should return null when there is no version line', (): void => {
		expect(readCollectorVersion(null)).toBeNull();
		expect(readCollectorVersion('')).toBeNull();
		expect(readCollectorVersion('x();\n// agent-vision collector 1.0.0\n')).toBeNull();
		expect(readCollectorVersion('// agent-vision collector 1.0\n')).toBeNull();
	});

	it('should compare versions as numbers rather than as text', (): void => {
		expect(compareVersions('1.9.0', '1.10.0')).toBeLessThan(0);
		expect(compareVersions('2.0.0', '1.99.99')).toBeGreaterThan(0);
		expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
	});
});

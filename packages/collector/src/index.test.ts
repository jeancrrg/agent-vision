import { describe, expect, it } from 'vitest';
import { COLLECTOR_VERSION } from './index';

describe('US-12: coletor', () => {
  it('declara uma versão semver', () => {
    expect(COLLECTOR_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

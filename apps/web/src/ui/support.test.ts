import { describe, expect, it } from 'vitest';
import { hasDirectoryPicker, isDemoMode } from './support';

describe('US-04: detecção de suporte', () => {
  it('há suporte quando existe window.showDirectoryPicker', () => {
    expect(hasDirectoryPicker({ showDirectoryPicker: () => undefined })).toBe(true);
  });

  it('não há suporte sem a função', () => {
    expect(hasDirectoryPicker({})).toBe(false);
    expect(hasDirectoryPicker({ showDirectoryPicker: undefined })).toBe(false);
  });
});

describe('US-04: modo demonstração', () => {
  it.each([
    ['?demo=1', true],
    ['?x=y&demo=1', true],
    ['', false],
    ['?demo=0', false],
    ['?demo', false],
  ])('a query "%s" liga a demonstração: %s', (search, expected) => {
    expect(isDemoMode(search)).toBe(expected);
  });
});

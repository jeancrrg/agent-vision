import { describe, expect, it } from 'vitest';
import { CONTRACT_VERSION } from './index';

describe('US-12: contrato de eventos', () => {
  it('está na versão maior 1', () => {
    expect(CONTRACT_VERSION).toBe(1);
  });
});

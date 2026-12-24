import { describe, expect, it } from 'vitest';
import { undash } from './text';

describe('undash', () => {
  it('replaces spaced em and en dashes with a comma', () => {
    expect(undash('DLF Phase 1 through 5 — premium sectors')).toBe('DLF Phase 1 through 5, premium sectors');
    expect(undash('2-3 months – market')).toBe('2-3 months, market');
    expect(undash('state-wise')).toBe('state-wise');
  });
});

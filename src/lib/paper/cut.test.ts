import { describe, expect, it } from 'vitest';
import { cutBandPath, rng } from './cut';

describe('cutBandPath', () => {
  it('starts and ends on the band floor', () => {
    const d = cutBandPath('band', 100, 20, 10);
    expect(d.startsWith('M0 20')).toBe(true);
    expect(d.endsWith('L100 20 Z')).toBe(true);
  });
});

describe('rng', () => {
  it('returns values in [0, 1)', () => {
    const r = rng(1);
    for (let i = 0; i < 1000; i += 1) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

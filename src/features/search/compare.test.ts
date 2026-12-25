import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { COMPARE_KEY, COMPARE_MAX, restoreCompare, savedCompare } from './compare';

describe('restoreCompare', () => {
  it('keeps a valid list', () => {
    expect(restoreCompare({ ids: [3, 9, 12] })).toEqual({ ids: [3, 9, 12] });
  });

  it('drops anything that is not a positive whole number, repeats, and extra homes', () => {
    expect(restoreCompare({ ids: [1, 1, '2', 0, -4, 2.5, null, 7, 8, 9, 10] }).ids).toEqual([1, 7, 8, 9].slice(0, COMPARE_MAX));
  });

  it('turns a damaged or old entry into an empty list', () => {
    for (const bad of [undefined, null, 'x', 5, [], { ids: 'x' }, { ids: { 0: 1 } }, {}]) expect(restoreCompare(bad)).toEqual({ ids: [] });
  });

  it('reads any stored value as at most four different homes, and reads its own answer unchanged', () => {
    const ids = fc.array(fc.oneof(fc.integer({ min: -2, max: 6 }), fc.jsonValue()), { maxLength: 9 });
    return fc.assert(
      fc.property(fc.oneof(fc.jsonValue(), fc.record({ ids })), (saved) => {
        const got = restoreCompare(saved);
        expect(got.ids.length).toBeLessThanOrEqual(COMPARE_MAX);
        expect(new Set(got.ids).size).toBe(got.ids.length);
        expect(got.ids.every((id) => Number.isInteger(id) && id > 0)).toBe(true);
        expect(restoreCompare(got)).toEqual(got);
      }),
    );
  });
});

describe('savedCompare', () => {
  it('writes the entry that the store reads back', async () => {
    const items = new Map([[COMPARE_KEY, savedCompare([3, 9])]]);
    const storage = { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });
    vi.resetModules();
    try {
      const { useCompare } = await import('./compare');
      await useCompare.persist.rehydrate();
      expect(useCompare.getState().ids).toEqual([3, 9]);
      useCompare.getState().toggle(12);
      expect(items.get(COMPARE_KEY)).toBe(savedCompare([3, 9, 12]));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

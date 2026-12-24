import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { collectPages } from './pages';

const page = (items: number[], next: string | null) => ({ items, next_cursor: next, has_more: next !== null, limit: 2, total: null });

describe('collectPages', () => {
  it('follows next_cursor until has_more is false', async () => {
    const fetchPage = vi.fn(async (cursor: string | null) => (cursor === null ? page([1, 2], 'a') : cursor === 'a' ? page([3, 4], 'b') : page([5], null)));
    expect(await collectPages(fetchPage)).toEqual([1, 2, 3, 4, 5]);
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([null, 'a', 'b']);
  });

  it('fails at the page cap: a cut list must not pass for the whole one', async () => {
    let n = 0;
    const fetchPage = vi.fn(async () => page([n], `c${(n += 1)}`));
    await expect(collectPages(fetchPage, 3)).rejects.toThrow('more than 3 pages');
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('fails when a cursor comes back a second time, instead of reading the same rows again', async () => {
    const fetchPage = vi.fn(async (cursor: string | null) => (cursor === 'a' ? page([2], 'b') : page([1], 'a')));
    await expect(collectPages(fetchPage)).rejects.toThrow('same cursor');
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([null, 'a', 'b']);
  });

  it('gives every row in order, or fails: never a part of the list', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(fc.integer(), { maxLength: 4 }), { minLength: 1, maxLength: 8 }), fc.integer({ min: 1, max: 8 }), fc.option(fc.nat({ max: 7 })), async (pages, cap, loopTo) => {
        // Page n is asked for with cursor n. `loopTo` makes the last page point back to an earlier one.
        const last = pages.length - 1;
        const next = (n: number) => (n < last ? String(n + 1) : loopTo !== null && loopTo <= last ? String(loopTo) : null);
        const read = collectPages(async (cursor) => page(pages[Number(cursor ?? 0)]!, next(Number(cursor ?? 0))), cap);
        if (next(last) === null && pages.length <= cap) expect(await read).toEqual(pages.flat());
        else await expect(read).rejects.toThrow();
      }),
    );
  });
});

import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { API_PAGE_LIMIT, DEFAULT_FETCH_TIMEOUT_MS, PAGINATED_COLLECTION_CACHE_VERSION, PaginationTruncatedError, buildApiCursorUrl, cacheKey, fetchPaginatedCollection, fetchPaginatedCollectionCached, fetchPaginatedCollectionWithFallbacks } from '../data/lib/paginatedApi.mjs';

const page = (payload) => ({ ok: true, json: async () => payload });

// Ported from the old site's scripts/__tests__/api-pagination.test.mjs.
describe('paginated API helper', () => {
  it('caps the page limit and omits the cursor on the first page', () => {
    expect(buildApiCursorUrl('https://api.360ghar.com/api/v1', '/properties/', null, 1000)).toBe('https://api.360ghar.com/api/v1/properties/?limit=100');
    expect(API_PAGE_LIMIT).toBe(100);
  });

  it('appends the opaque cursor on later pages, and extra query parameters first', () => {
    expect(buildApiCursorUrl('https://api.360ghar.com/api/v1', '/properties/', 'YWJjMTIz', 100)).toBe('https://api.360ghar.com/api/v1/properties/?limit=100&cursor=YWJjMTIz');
    expect(buildApiCursorUrl('https://api.360ghar.com/api/v1', '/properties', null, 50, { city: 'Gurgaon', purpose: 'buy', skip: undefined })).toBe('https://api.360ghar.com/api/v1/properties?city=Gurgaon&purpose=buy&limit=50');
  });

  it('walks cursor pages until has_more is false, with GET only', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push([url, init.method]);
      const cursor = new URL(url).searchParams.get('cursor');
      return page(cursor ? { items: [{ id: 3 }], next_cursor: null, has_more: false } : { items: [{ id: 1 }, { id: 2 }], next_cursor: 'page-2-cursor', has_more: true });
    };
    const items = await fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/properties/', fetchImpl });
    expect(items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(calls.map((c) => c[0])).toEqual(['https://api.360ghar.com/api/v1/properties/?limit=100', 'https://api.360ghar.com/api/v1/properties/?limit=100&cursor=page-2-cursor']);
    expect(calls.every((c) => c[1] === 'GET')).toBe(true);
  });

  it('raises a truncation error at maxPages instead of returning partial data', async () => {
    let n = 0;
    const fetchImpl = async () => page({ items: [{ id: ++n }], next_cursor: `c${n}`, has_more: true });
    const error = await fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl, maxPages: 3 }).catch((caught) => caught);
    expect(error).toBeInstanceOf(PaginationTruncatedError);
    expect(error).toMatchObject({
      name: 'PaginationTruncatedError',
      items: [{ id: 1 }, { id: 2 }, { id: 3 }],
      maxPages: 3,
    });
  });

  it('stops on an empty page', async () => {
    let n = 0;
    const fetchImpl = async () => page(++n === 1 ? { items: [{ id: 1 }], next_cursor: 'c', has_more: true } : { items: [], next_cursor: 'd', has_more: true });
    expect(await fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl })).toHaveLength(1);
  });

  it('raises a truncation error when a page claims more data without a cursor', async () => {
    const error = await fetchPaginatedCollection({
      baseUrl: 'https://api.360ghar.com/api/v1',
      path: '/x',
      fetchImpl: async () => page({ items: [{ id: 1 }], has_more: true }),
    }).catch((caught) => caught);
    expect(error).toBeInstanceOf(PaginationTruncatedError);
    expect(error.items).toEqual([{ id: 1 }]);
  });

  it('throws on a non-2xx answer', async () => {
    const fetchImpl = async () => ({ ok: false, status: 500 });
    await expect(fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl })).rejects.toThrow('HTTP 500');
  });

  it('waits for a numeric Retry-After before retrying a rate-limited page', async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const fetchImpl = async () => {
      attempts += 1;
      return attempts === 1
        ? { ok: false, status: 429, headers: { get: () => '0.1' } }
        : page({ items: [{ id: 1 }], next_cursor: null, has_more: false });
    };
    try {
      const result = fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl });
      await vi.advanceTimersByTimeAsync(99);
      expect(attempts).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(result).resolves.toEqual([{ id: 1 }]);
      expect(attempts).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts an HTTP-date Retry-After value', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'));
    let attempts = 0;
    const fetchImpl = async () => {
      attempts += 1;
      return attempts === 1
        ? { ok: false, status: 429, headers: { get: () => 'Thu, 03 Dec 2026 00:00:01 GMT' } }
        : page({ items: [{ id: 1 }], next_cursor: null, has_more: false });
    };
    try {
      const result = fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl });
      await vi.advanceTimersByTimeAsync(999);
      expect(attempts).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(result).resolves.toEqual([{ id: 1 }]);
      expect(attempts).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not retry when Retry-After exceeds the bounded wait', async () => {
    let attempts = 0;
    const fetchImpl = async () => {
      attempts += 1;
      return { ok: false, status: 503, headers: { get: () => '6' } };
    };
    await expect(fetchPaginatedCollection({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl })).rejects.toThrow('HTTP 503');
    expect(attempts).toBe(1);
  });

  it('does not rerun a collection after a truncation error', async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return page({ items: [{ id: calls }], next_cursor: `c${calls}`, has_more: true });
    };
    await expect(fetchPaginatedCollectionWithFallbacks({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/x', fetchImpl, pageSizes: [100, 50], maxPages: 1 })).rejects.toBeInstanceOf(PaginationTruncatedError);
    expect(calls).toBe(1);
  });

  it('misses cache entries written by the previous collection format', async () => {
    const cache = await mkdtemp(path.join(os.tmpdir(), '360ghar-pagination-cache-'));
    const previousCacheDir = process.env.DATA_CACHE_DIR;
    process.env.DATA_CACHE_DIR = cache;
    const baseUrl = 'https://api.360ghar.com/api/v1';
    const pathName = '/properties';
    const query = { city: 'Gurgaon', purpose: 'buy' };
    const maxPages = 3;
    const oldKey = cacheKey(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`, pathName, JSON.stringify(query), maxPages);
    await writeFile(path.join(cache, `${oldKey}.json`), JSON.stringify([{ id: 'legacy-partial' }]));
    let calls = 0;
    try {
      const items = await fetchPaginatedCollectionCached({
        baseUrl,
        path: pathName,
        query,
        maxPages,
        fetchImpl: async () => {
          calls += 1;
          return page({ items: [{ id: 'fresh' }], next_cursor: null, has_more: false });
        },
      });
      expect(PAGINATED_COLLECTION_CACHE_VERSION).toBe('v2');
      expect(calls).toBe(1);
      expect(items).toEqual([{ id: 'fresh' }]);
      expect(JSON.parse(await readFile(path.join(cache, `${cacheKey(PAGINATED_COLLECTION_CACHE_VERSION, `${baseUrl}/`, pathName, JSON.stringify(query), maxPages)}.json`), 'utf8'))).toEqual([{ id: 'fresh' }]);
    } finally {
      if (previousCacheDir === undefined) delete process.env.DATA_CACHE_DIR;
      else process.env.DATA_CACHE_DIR = previousCacheDir;
      await rm(cache, { recursive: true, force: true });
    }
  });

  it('has a long default timeout for slow API responses', () => {
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBe(120000);
  });

  it('retries with a smaller page size after a failure', async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      const limit = Number(new URL(url).searchParams.get('limit'));
      if (limit === 100) return { ok: false, status: 504, headers: { get: () => '0' } };
      const cursor = new URL(url).searchParams.get('cursor');
      return page(cursor ? { items: [{ id: 'blog-3' }], next_cursor: null, has_more: false } : { items: [{ id: 'blog-1' }, { id: 'blog-2' }], next_cursor: 'blog-page-2', has_more: true });
    };
    const items = await fetchPaginatedCollectionWithFallbacks({ baseUrl: 'https://api.360ghar.com/api/v1', path: '/blog/posts', fetchImpl, pageSizes: [100, 50] });
    expect(items.map((i) => i.id)).toEqual(['blog-1', 'blog-2', 'blog-3']);
    expect(calls).toContain('https://api.360ghar.com/api/v1/blog/posts?limit=50&cursor=blog-page-2');
  });
});

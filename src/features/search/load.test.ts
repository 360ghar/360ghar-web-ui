import { afterEach, expect, it, vi } from 'vitest';
import { parseFilters } from './filters';
import { loadFirstPage } from './load';

vi.mock('@/lib/api/amenities', () => ({ fetchAmenities: async () => [] }));
afterEach(() => vi.unstubAllGlobals());

it.each([200, 404, 422])('preserves search filters, totals and cursor with cards status %s', async (status) => {
  const fetch = vi.fn(async (request: Request) => {
    if (status !== 200 && request.url.includes('/cards?')) return Response.json({}, { status });
    return Response.json({ items: [{ id: 123, title: 'Listing' }], limit: 12, total: 21, next_cursor: 'more', has_more: true });
  });
  vi.stubGlobal('fetch', fetch);
  const { page } = await loadFirstPage(parseFilters(new URLSearchParams('purpose=rent&locality=Sector+56')));
  expect(page).toMatchObject({ items: [{ id: 123, title: 'Listing' }], total: 21, next_cursor: 'more', has_more: true });
  const urls = fetch.mock.calls.map(([request]) => new URL(request.url));
  expect(urls.map((url) => url.pathname)).toEqual(['/api/v1/properties/cards', ...(status === 200 ? [] : ['/api/v1/properties'])]);
  for (const url of urls) {
    expect(url.search).toBe(urls[0]!.search);
    expect(url.searchParams.get('locality')).toBe('Sector 56');
    expect(url.searchParams.get('purpose')).toBe('rent');
    expect(url.searchParams.get('include_total')).toBe('true');
  }
});

it('shares concurrent identical SSR reads without mixing filters or retaining results', async () => {
  const fetch = vi.fn(async (request: Request) => Response.json({ items: [{ id: 1, purpose: new URL(request.url).searchParams.get('purpose') }], total: 1, has_more: false, next_cursor: null, limit: 12 }));
  vi.stubGlobal('fetch', fetch);
  const rent = parseFilters(new URLSearchParams('purpose=rent'));
  const buy = parseFilters(new URLSearchParams('purpose=buy'));
  const results = await Promise.all([loadFirstPage(rent), loadFirstPage(rent), loadFirstPage(buy)]);
  expect(results.map((r) => r.page?.items[0]?.purpose)).toEqual(['rent', 'rent', 'buy']);
  expect(fetch.mock.calls.map(([request]) => new URL(request.url).searchParams.get('purpose')).sort()).toEqual(['buy', 'rent']);
  await loadFirstPage(rent);
  expect(fetch).toHaveBeenCalledTimes(3);
});

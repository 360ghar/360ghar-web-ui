import type { AstroGlobal } from 'astro';
import { afterEach, expect, it, vi } from 'vitest';
import { loadLanding } from './load';

vi.mock('@/lib/api/amenities', () => ({ fetchAmenities: async () => [] }));
afterEach(() => vi.unstubAllGlobals());

const context = () => ({
  url: new URL('https://360ghar.com/gurgaon/buy/flats'),
  params: { city: 'gurgaon', intent: 'buy', type: 'flats' },
  response: { headers: new Headers(), status: 200 },
} as unknown as AstroGlobal);

function mockListing(total: number, status = 200) {
  const urls: URL[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    urls.push(url);
    if (url.pathname.endsWith('/landing-counts')) {
      return Response.json([
        { purpose: 'buy', property_type: 'villa', total: 18, city_total: 2 },
        { purpose: 'buy', property_type: 'house', total: 5, city_total: 0 },
        { purpose: 'rent', property_type: 'apartment', total: 8, city_total: 4 },
        { purpose: 'short_stay', property_type: 'apartment', total: 7, city_total: 0 },
      ], { status });
    }
    const limit = Number(url.searchParams.get('limit'));
    const count = limit === 1 ? 3 : total;
    return Response.json({
      items: Array.from({ length: Math.min(limit, count) }, (_, i) => ({ id: i + 1, purpose: 'buy', bedrooms: 3, base_price: 5000000 })),
      limit, has_more: count > limit, next_cursor: count > limit ? 'more' : null, total: count,
    });
  });
  return urls;
}

it('uses a single grouped read for city aliases and the two global links with no extra sample for zero homes', async () => {
  const urls = mockListing(0);
  const result = await loadLanding(context(), undefined);
  expect(result.ok && result.indexable).toBe(false);
  expect(result.ok && result.related.map(({ href, count }) => [href, count])).toEqual([
    ['/properties?purpose=buy', 23], ['/properties?purpose=short_stay&property_type=apartment', 7],
    ['/gurgaon/rent/flats', 4], ['/gurgaon/buy/villa', 2],
  ]);
  expect(urls.map((u) => u.pathname)).toEqual(['/api/v1/properties/cards', '/api/v1/properties/landing-counts']);
  expect(urls[1]!.searchParams.get('city')).toBe('Gurgaon');
});

it.each([1, 12, 13, 101])('uses a larger sample only when there are more homes (%i)', async (n) => {
  const urls = mockListing(n);
  const result = await loadLanding(context(), undefined);
  expect(result.ok && result.homes).toHaveLength(Math.min(n, 100));
  expect(urls.map((u) => u.searchParams.get('limit'))).toEqual(n > 12 ? ['12', '100'] : ['12']);
  expect(urls.every((u) => u.pathname.endsWith('/cards'))).toBe(true);
  expect(urls.map((u) => u.searchParams.has('include_total'))).toEqual(n > 12 ? [true, false] : [true]);
});

it.each([404, 422, 500])('only fans out for an older API (%i)', async (status) => {
  const urls = mockListing(0, status);
  const astro = context();
  const result = await loadLanding(astro, undefined);
  expect(urls.filter((u) => u.searchParams.get('limit') === '1').length > 0).toBe(status !== 500);
  expect(result.ok && result.related.length).toBe(status === 500 ? 0 : 4);
  expect(urls.filter((u) => u.searchParams.get('limit') === '1').every((u) => u.searchParams.has('include_total'))).toBe(true);
  expect(astro.response.status).toBe(200);
  if (status === 500) expect(astro.response.headers.get('Cloudflare-CDN-Cache-Control')).toContain('max-age=60,');
});

it.each([
  [{ budget: 'under-50-lakhs' }, 'price_min=9000000', { price_max: '5000000', price_min: null }],
  [{ bhk: '4-bhk' }, 'bedrooms_max=2', { bedrooms_min: '4', bedrooms_max: null }],
])('keeps the budget or BHK of the page when the query contradicts it (%o, %s)', async (facet, search, sent) => {
  const urls = mockListing(3);
  const astro = { ...context(), url: new URL(`https://360ghar.com/gurgaon/buy/flats?${search}`) } as AstroGlobal;
  await loadLanding(astro, facet);
  for (const [name, value] of Object.entries(sent)) expect(urls[0]!.searchParams.get(name), name).toBe(value);
});

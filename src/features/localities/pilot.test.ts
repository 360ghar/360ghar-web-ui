import { places } from 'virtual:locality-pilot';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { localityEntries } from '@/features/feeds/data';
import type { FirstPage } from '@/features/search/load';
import { redirectLocation } from '@/lib/redirects';
import { resolveIntent } from './intentIndex';
import { listingMatch } from './slugs';
import { requestPages } from './requestPages';
import worker from '@/worker';
import { matchesLayout } from './pilot';
import amenities from './pilotAmenities.json';

const env = vi.hoisted(() => ({ LOCALITY_HTML_PILOT: '1', ASSETS: { fetch: vi.fn() } }));
vi.mock('cloudflare:workers', () => ({ env }));
const stubs = vi.hoisted(() => ({ handle: vi.fn(), loadFirstPage: vi.fn() }));
vi.mock('@astrojs/cloudflare/handler', () => ({ handle: stubs.handle }));
vi.mock('@/features/search/load', () => ({ loadFirstPage: stubs.loadFirstPage }));

const page = { items: [], limit: 12, total: 0, next_cursor: null, has_more: false };
const first: FirstPage = { page, error: null, amenities };
const slug = 'sector-56-gurgaon';
const path = '/locality/' + slug + '/buy';
const render = (target = path, init: RequestInit = {}) => {
  const url = new URL(target, 'https://360ghar.com');
  const request = new Request(url, init);
  return worker.fetch(request, {} as never, {} as never);
};

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  vi.stubEnv('PROD', true);
  stubs.handle.mockReset().mockImplementation(async () => new Response('dynamic'));
  stubs.loadFirstPage.mockReset().mockResolvedValue(first);
  env.LOCALITY_HTML_PILOT = '1';
  env.ASSETS.fetch.mockReset();
});

it('only pilots indexable canonical buy and rent URLs', () => {
  const paths = new Set(localityEntries().map((entry) => entry.path));
  expect(Object.keys(places)).toHaveLength(128);
  for (const s of Object.keys(places)) {
    expect(places[s]).toEqual(listingMatch(resolveIntent(s)!.locality));
    for (const intent of ['buy', 'rent']) {
      const target = '/locality/' + s + '/' + intent;
      expect(paths.has(target)).toBe(true);
      expect(redirectLocation(target)).toBeNull();
    }
  }
});

it('requires a successful complete empty first page and identical options in order', () => {
  expect(matchesLayout(first)).toBe(true);
  for (const override of [null, { ...page, total: null }, { ...page, total: 1 }, { ...page, limit: 24 },
    { ...page, has_more: true }, { ...page, next_cursor: 'next' }, { ...page, items: [{ id: 7 }] }]) {
    expect(matchesLayout({ ...first, page: override } as FirstPage)).toBe(false);
  }
  for (const options of [[], [...amenities].reverse(), amenities.map((a) => ({ ...a, title: a.title + '!' }))]) {
    expect(matchesLayout({ ...first, amenities: options })).toBe(false);
  }
  expect(matchesLayout({ ...first, error: new Error() } as FirstPage)).toBe(false);
});

it('skips private, filtered, noncanonical, non-GET and disabled requests before the asset lookup', async () => {
  for (const target of [path + '?q=office', path + '?utm_source=google', path + '/', '/hi' + path + '?q=office', '/locality/unknown/buy', path.toUpperCase()]) {
    expect(await (await render(target)).text()).toBe('dynamic');
  }
  for (const name of ['Cookie', 'Authorization']) expect(await (await render(path, { headers: { [name]: 'test' } })).text()).toBe('dynamic');
  expect(await (await render(path, { method: 'HEAD' })).text()).toBe('dynamic');
  env.LOCALITY_HTML_PILOT = '0';
  expect(await (await render()).text()).toBe('dynamic');
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  expect(stubs.loadFirstPage).not.toHaveBeenCalled();
});

it('blocks direct layout requests before Astro or the assets binding', async () => {
  const response = await render('/layout-data/en/' + slug + '/buy.bin');
  expect(response.status).toBe(404);
  expect(response.headers.get('x-robots-tag')).toBe('noindex');
  expect(response.body).toBeNull();
  expect(stubs.handle).not.toHaveBeenCalled();
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
});

it('streams only the expected asset with the HTML policy and falls back on asset failures', async () => {
  env.ASSETS.fetch.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response('wrong type')).mockResolvedValueOnce(new Response('layout', {
      headers: { 'Content-Type': 'application/octet-stream', 'X-Robots-Tag': 'noindex', ETag: '"static"' },
    }));
  for (let i = 0; i < 3; i++) expect(await (await render()).text()).toBe('dynamic');
  const res = await render();
  expect(await res?.text()).toBe('layout');
  expect(res?.headers.get('cache-control')).toContain('must-revalidate');
  expect(res?.headers.get('content-type')).toContain('text/html');
  expect(res?.headers.has('x-robots-tag')).toBe(false);
  expect(res?.headers.has('etag')).toBe(false);
  expect(env.ASSETS.fetch).toHaveBeenCalledWith('https://360ghar.com/layout-data/en/' + slug + '/buy.bin');
});

it('hands off live results only to the same request and drops them even when rendering throws', async () => {
  const populated = { ...first, page: { ...page, items: [{ id: 5 }], total: 1 } };
  stubs.loadFirstPage.mockResolvedValue(populated);
  stubs.handle.mockImplementation(async (req: Request) => {
    expect(requestPages.get(req)).toBe(populated);
    expect(requestPages.has(new Request(req.url))).toBe(false);
    throw new Error('render failed');
  });
  await expect(render()).rejects.toThrow('render failed');
  expect(requestPages.has(stubs.handle.mock.calls[0]![0])).toBe(false);
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  expect(stubs.loadFirstPage).toHaveBeenCalledWith(expect.objectContaining({ locality: 'Sector 56', purpose: 'buy' }));
});

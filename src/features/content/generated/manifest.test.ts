import { afterEach, expect, it, vi } from 'vitest';


afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const item = { entity_type: 'locality', slug: 'sector-56', locale: 'hi' };
const manifest = (items: unknown[] = [], truncated = false, policy = 'public, max-age=300') =>
  Response.json({ items, truncated }, { headers: { 'cache-control': policy } });

it.each([
  () => manifest([], true),
  () => manifest([], false, 'no-store'),
  () => manifest([], false, 'private'),
  () => manifest([], false, 'max-age=0'),
  () => manifest([], false, 'public, max-age=300, s-maxage=0'),
  () => manifest([], false, 'max-age=300'),
  () => manifest([], false, ''),
  () => manifest([{}]),
  () => Response.json({ items: [], truncated: false }, { headers: { 'cache-control': 'public, max-age=30', age: '30' } }),
  () => Response.json({ items: [], truncated: false }, { headers: { 'cache-control': 'public, max-age=30', vary: 'Cookie' } }),
  () => new Response('busy', { status: 503 }),
  () => Response.json({ items: [] }),
])('falls back to an individual lookup when absence is uncertain', async (response) => {
  const { loadGenerated } = await import('./load');
  const fetch = vi.fn().mockResolvedValueOnce(response()).mockResolvedValueOnce(Response.json({ indexable: false }));
  vi.stubGlobal('fetch', fetch);
  expect(await loadGenerated('property', '12', 'en')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1]![0].url).toContain('/content/property/12');
});

it('coalesces concurrent reads, scopes by locale and entity, then sees publication', async () => {
  const { loadGenerated } = await import('./load');
  const { knownMissing } = await import('./manifest');
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValueOnce(manifest([item])).mockResolvedValueOnce(manifest([{ ...item, locale: 'en' }]));
  vi.stubGlobal('fetch', fetch);
  expect(await Promise.all([knownMissing('locality', item.slug, 'hi'), knownMissing('locality', item.slug, 'en'),
    knownMissing('property', item.slug, 'hi')])).toEqual([false, true, true]);
  expect(await loadGenerated('locality', item.slug, 'en')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(30_001);
  expect(await knownMissing('locality', item.slug, 'en')).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('uses only the remaining lifetime of a cached manifest', async () => {
  const { knownMissing } = await import('./manifest');
  vi.useFakeTimers();
  const cached = manifest([], false, 'public, max-age=30');
  cached.headers.set('age', '28');
  const fetch = vi.fn().mockResolvedValueOnce(cached).mockResolvedValueOnce(manifest([item]));
  vi.stubGlobal('fetch', fetch);
  expect(await knownMissing('locality', item.slug, 'hi')).toBe(true);
  vi.advanceTimersByTime(2000);
  expect(await knownMissing('locality', item.slug, 'hi')).toBe(false);
});

it('backs off a failing probe but continues individual reads and recovers', async () => {
  const { loadGenerated } = await import('./load');
  vi.useFakeTimers();
  const fetch = vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ indexable: false }))
    .mockResolvedValueOnce(Response.json({ indexable: false }))
    .mockResolvedValueOnce(manifest([]));
  vi.stubGlobal('fetch', fetch);
  await loadGenerated('property', '12', 'en');
  await loadGenerated('property', '13', 'en');
  vi.advanceTimersByTime(10_000);
  await loadGenerated('property', '14', 'en');
  expect(fetch.mock.calls.map(([request]) => new URL(request.url).pathname)).toEqual([
    '/api/v1/content/manifest', '/api/v1/content/property/12', '/api/v1/content/property/13', '/api/v1/content/manifest',
  ]);
});

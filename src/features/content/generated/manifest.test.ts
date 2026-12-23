import { afterEach, expect, it, vi } from 'vitest';
import { knownMissing } from './manifest';
import { loadGenerated } from './load';

afterEach(() => {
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
  () => new Response('busy', { status: 503 }),
  () => Response.json({ items: [] }),
])('falls back to an individual lookup when absence is uncertain', async (response) => {
  const fetch = vi.fn().mockResolvedValueOnce(response()).mockResolvedValueOnce(Response.json({ indexable: false }));
  vi.stubGlobal('fetch', fetch);
  expect(await loadGenerated('property', '12', 'en')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1]![0].url).toContain('/content/property/12');
});

it('coalesces concurrent reads, scopes by locale and entity, then sees publication', async () => {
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

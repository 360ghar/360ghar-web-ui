import { api, call } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import type { LocalityHome } from '@/lib/api/types';
import { collectPages } from '@/lib/api/pages';
import { memo } from '@/lib/memo';

// The sitemap and feeds still need the full listing.
// The list cursor is keyset on (sort value, id), so a page never repeats or skips a home. The id dedupe stays as a guard.
export const allProperties = () =>
  memo('feed-properties', 30 * 60_000, async () => {
    const homes = await collectPages((cursor) => call(api.GET('/api/v1/properties', { params: { query: { limit: 100, ...(cursor ? { cursor } : {}) } } })));
    return [...new Map(homes.map((p) => [p.id, p])).values()];
  });

// Overview and city pages only need cards plus the address and publication date.
let retryInventoryAt = 0;

export async function localityHomes(): Promise<LocalityHome[]> {
  if (Date.now() < retryInventoryAt) return allProperties();
  try {
    return await memo('locality-inventory', 30 * 60_000, async () => {
      const homes = await collectPages((cursor) => call(api.GET('/api/v1/properties/locality-inventory', {
        params: { query: { limit: 100, ...(cursor ? { cursor } : {}) } },
      })));
      return [...new Map(homes.map((p) => [p.id, p])).values()];
    });
  } catch (error) {
    // A rolled-back API may match the integer detail route. Back off the
    // probe, but keep the fallback feed's own expiration and start at page one.
    if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
      retryInventoryAt = Date.now() + 30_000;
      return allProperties();
    }
    throw error;
  }
}

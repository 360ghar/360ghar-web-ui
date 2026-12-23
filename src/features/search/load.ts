import { api, attempt, call } from '@/lib/api/client';
import type { ListingPage } from '@/features/search/listingItem';
import type { ApiError } from '@/lib/api/errors';
import type { Amenity } from '@/lib/api/types';
import { fetchAmenities } from '@/lib/api/amenities';
import { memo } from '@/lib/memo';
import { toApiQuery, toSearchParams, type Filters } from './filters';
import { toAmenityOption, toListingItem, type AmenityOption } from './listingItem';

export async function loadAmenities(): Promise<Amenity[]> {
  try {
    return await memo('amenities', 6 * 3600_000, fetchAmenities);
  } catch {
    return [];
  }
}

export type FirstPage = { page: ListingPage | null; error: ApiError | null; amenities: AmenityOption[] };

async function requestCards(query: ReturnType<typeof toApiQuery>) {
  const params = { query };
  const result = await attempt(api.GET('/api/v1/properties/cards', { params }));
  // An older deployment may route "cards" to the integer property detail route.
  if (result.error?.status === 404 || result.error?.status === 422) {
    return attempt(api.GET('/api/v1/properties', { params }));
  }
  return result;
}

// Share only in-flight anonymous SSR searches. The key includes every API
// parameter and no response, error or request stream survives completion.
const pending = new Map<string, ReturnType<typeof requestCards>>();
export function searchCards(filters: Filters, page = { limit: 12, total: true }) {
  const query = toApiQuery(filters, page);
  if (typeof window !== 'undefined') return requestCards(query);
  const key = JSON.stringify(query);
  const hit = pending.get(key);
  if (hit) return hit;
  const result = requestCards(query).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}

/**
 * Page 1 for a listing, rendered on the server. Never throws. The homes and
 * amenities are cut to what the results island reads: they go into the HTML.
 */
export async function loadFirstPage(filters: Filters): Promise<FirstPage> {
  const [res, amenities] = await Promise.all([
    searchCards(filters),
    loadAmenities(),
  ]);
  const page = res.data;
  return { page: page ? { ...page, items: page.items.map(toListingItem) } : null, error: res.error, amenities: amenities.map(toAmenityOption) };
}

/**
 * How many homes are listed in all (no filters), for the listing header.
 * Kept for 10 minutes per server instance; an unfiltered page 1 passes its own total.
 */
async function loadInventoryTotal(known?: number | null): Promise<number | null> {
  try {
    return await memo('inventory-total', 10 * 60_000, async () => {
      if (typeof known === 'number') return known;
      const d = await call(api.GET('/api/v1/properties', { params: { query: { limit: 1, include_total: true } } }));
      return d.total;
    });
  } catch {
    return null;
  }
}

/** Page 1 and the header total. A filtered search counts all homes in parallel; an unfiltered page 1 is that count. */
export async function loadListing(filters: Filters) {
  const unfiltered = toSearchParams(filters).toString() === '';
  const [first, all] = await Promise.all([loadFirstPage(filters), unfiltered ? null : loadInventoryTotal()]);
  return { first, inventory: unfiltered ? await loadInventoryTotal(first.page?.total) : all };
}

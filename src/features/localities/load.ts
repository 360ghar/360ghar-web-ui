import type { LocalityHome } from '@/lib/api/types';
import { citySlug, nearbyLocalities, type Locality } from './data';
import { homesIn, listedPlaces, liveHomes, type ListedPlace } from './live';

export type LocalityData = {
  homes: LocalityHome[];
  /** Other places with homes now, shown when this place has none. */
  listed: ListedPlace[];
  /** Live home count per nearby locality slug. */
  nearbyCounts: Record<string, number>;
  failed: boolean;
};

// Reuse ordered groups and photo picks for empty overviews only. The city
// hub has its own excluded photos. A new inventory drops the entire index.
const byInventory = new WeakMap<LocalityHome[], Map<string, ListedPlace[]>>();
function alternatives(all: LocalityHome[], city: string) {
  let groups = byInventory.get(all);
  if (!groups) byInventory.set(all, groups = new Map());
  let places = groups.get(city);
  if (!places) groups.set(city, places = listedPlaces(all, city));
  return places;
}

/** Live homes and data for a locality page. Never throws. */
export async function loadLocality(l: Locality): Promise<LocalityData> {
  const all = await liveHomes();
  if (!all) return { homes: [], listed: [], nearbyCounts: {}, failed: true };
  const homes = homesIn(l, all);
  const nearbyCounts = Object.fromEntries(nearbyLocalities(l).map((n) => [n.slug, homesIn(n, all).length]));
  const listed = homes.length ? [] : alternatives(all, citySlug(l.city)).filter((x) => x.locality !== l).slice(0, 4);
  return { homes, listed, nearbyCounts, failed: false };
}

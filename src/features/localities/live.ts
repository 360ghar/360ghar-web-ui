/**
 * Live homes for place pages, matched on the server from the compact inventory of
 * homes (one cached call, shared with city pages). The API's `locality`
 * filter is a substring match ("Sector 8" also returns Sector 85), so the
 * place pages match names exactly here instead.
 */
import type { LocalityHome, PropertyImage } from '@/lib/api/types';
import { localityHomes } from '@/lib/listings/homes';
import { isPlaceholderPrice, percentile } from '@/lib/listings/prices';
import { LISTED_LOCALITIES, citySlug, type Locality } from './data';

/** Every live home, or null when the backend is down. Never throws. */
export async function liveHomes(): Promise<LocalityHome[] | null> {
  try {
    return await localityHomes();
  } catch {
    return null;
  }
}

const norm = (s: string | null | undefined) => ` ${(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const AREA_TYPES = new Set(['locality', 'sector', 'phase']);
const sameCity = (p: LocalityHome, l: Locality) => citySlug(p.city ?? '') === citySlug(l.city);

/** Address parts that say where the home is, without "near X" parts. */
function placeText(p: LocalityHome): string {
  const parts = [p.title, p.sub_locality, ...(p.full_address ?? '').split(',')].filter((x) => x && !/^\s*near\b/i.test(x));
  return norm(parts.join(' , '));
}

// A new localityHomes snapshot has a new array identity. Never hold an old
// snapshot alive or redo normalization for every neighbor on every render.
function indexHomes(homes: LocalityHome[]) {
  return homes.map((p) => ({
    home: p, city: citySlug(p.city ?? ''), locality: norm(p.locality),
    sub: norm(p.sub_locality), text: placeText(p),
  }));
}
const snapshots = new WeakMap<LocalityHome[], ReturnType<typeof indexHomes>>();

export function homesIn(l: Locality, homes: LocalityHome[]): LocalityHome[] {
  let rows = snapshots.get(homes);
  if (!rows) {
    rows = indexHomes(homes);
    snapshots.set(homes, rows);
  }
  const city = citySlug(l.city);
  const names = [l.name, ...(l.aliases ?? [])].map(norm);
  const phrases = AREA_TYPES.has(l.entityType) ? [] : names.filter((n) => n.trim().length >= 6);
  return rows.filter((row) => row.city === city &&
    (names.includes(row.locality) || names.includes(row.sub) || phrases.some((n) => row.text.includes(n))))
    .map((row) => row.home).sort(newestFirst);
}

export const newestFirst = (a: LocalityHome, b: LocalityHome) => (b.created_at ?? '').localeCompare(a.created_at ?? '');

/**
 * Homes of one purpose: how many, the lowest real price, and the middle half
 * of the prices (25th to 75th percentile) once at least 3 real prices exist.
 * Stand-in prices (isPlaceholderPrice, D8) are counted but not priced.
 */
export type Range = { n: number; min: number | null; lo: number | null; hi: number | null };

function range(homes: LocalityHome[], price: (p: LocalityHome) => number | null | undefined, placeholder: (p: LocalityHome) => boolean = () => false): Range | null {
  if (!homes.length) return null;
  const v = homes
    .filter((p) => !placeholder(p))
    .map(price)
    .filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0)
    .sort((a, b) => a - b);
  return { n: homes.length, min: v[0] ?? null, lo: v.length >= 3 ? percentile(v, 25) : null, hi: v.length >= 3 ? percentile(v, 75) : null };
}

export type Summary = { total: number; buy: Range | null; rent: Range | null; stay: Range | null };

/** Counts and price ranges by purpose, from the homes themselves. */
export function summarize(homes: LocalityHome[]): Summary {
  const of = (purpose: LocalityHome['purpose']) => homes.filter((p) => p.purpose === purpose);
  return {
    total: homes.length,
    buy: range(of('buy'), (p) => p.base_price, isPlaceholderPrice),
    rent: range(of('rent'), (p) => p.monthly_rent),
    stay: range(of('short_stay'), (p) => p.daily_rate),
  };
}

/**
 * How telling a photo is of a place, lower is better. The captions are more
 * reliable than image_category here: files captioned "Building Exterior"
 * (category exterior) mostly show the flat's front door, while "Exterior Front"
 * and "Street View" show the building and the view from the balcony.
 */
function photoRank(i: PropertyImage): number {
  const c = (i.caption ?? '').toLowerCase();
  if (/exterior front|facade|arrival court|skyline|colony view/.test(c)) return 0;
  if (/street view|balcony exterior/.test(c)) return 1;
  if (/balcony|terrace/.test(c)) return 2;
  if (/living room/.test(c)) return 3;
  if (i.image_category === 'hall') return 4;
  if (i.image_category === 'exterior') return 5;
  return 9;
}

/**
 * The most telling photo among some homes (newest first) that is not in `used`.
 * The pick is added to `used`, so cards on one page never repeat a photo.
 */
export function bestPhoto(homes: LocalityHome[], used: Set<string>): string | null {
  const all = homes.flatMap((p, n) => [...(p.images ?? []).map((i) => ({ url: i.image_url, rank: photoRank(i), n })), { url: p.main_image_url ?? '', rank: 8, n }]);
  const pick = all.filter((x) => x.url && !used.has(x.url)).sort((a, b) => a.rank - b.rank || a.n - b.n)[0];
  if (!pick) return null;
  used.add(pick.url);
  return pick.url;
}

export type ListedPlace = { locality: Locality; homes: LocalityHome[]; photo: string | null };

const areasByCity = new Map<string, Map<string, Locality>>();
function areaIndex(city: string) {
  const cached = areasByCity.get(city);
  if (cached) return cached;
  const areas = new Map<string, Locality>();
  for (const l of LISTED_LOCALITIES) {
    if (!AREA_TYPES.has(l.entityType) || citySlug(l.city) !== city) continue;
    const key = norm(l.name);
    if (!areas.has(key)) areas.set(key, l);
  }
  if (areas.size) areasByCity.set(city, areas);
  return areas;
}

/**
 * Places that have live homes now, most homes first. Each home counts once,
 * under the area entity (sector, locality, phase) that matches its locality.
 * `used` holds the photo URLs already on the page; each place gets its own photo.
 */
export function listedPlaces(homes: LocalityHome[], city = 'gurgaon', used: Set<string> = new Set()): ListedPlace[] {
  const areas = areaIndex(city);
  const groups = new Map<Locality, LocalityHome[]>();
  for (const p of homes) {
    const l = areas.get(norm(p.locality));
    if (l && sameCity(p, l)) {
      const group = groups.get(l);
      if (group) group.push(p);
      else groups.set(l, [p]);
    }
  }
  return [...groups]
    .map(([locality, hs]) => ({ locality, homes: [...hs].sort(newestFirst) }))
    .sort((a, b) => b.homes.length - a.homes.length || a.locality.name.localeCompare(b.locality.name))
    .map((x) => ({ ...x, photo: bestPhoto(x.homes, used) }));
}

/** Lowest and highest real asking price of the homes for sale, or null when none has one. Stand-in prices are skipped. */
export function saleBounds(homes: LocalityHome[]): { n: number; low: number; high: number } | null {
  const v = homes
    .filter((p) => p.purpose === 'buy' && !isPlaceholderPrice(p))
    .map((p) => p.base_price)
    .filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0);
  return v.length ? { n: v.length, low: Math.min(...v), high: Math.max(...v) } : null;
}

/**
 * Title of a locality page from live listings: the place, asking prices when
 * a listing has a real price, and the month. Null when empty or too long.
 */
export function localityTitle(name: string, city: string, homes: LocalityHome[], month: string, hi = false): string | null {
  const priced = (p: LocalityHome) => (p.purpose === 'buy' ? !isPlaceholderPrice(p) && (p.base_price ?? 0) > 0 : (p.monthly_rent ?? 0) > 0);
  const parts = [
    ...(homes.some(priced) ? [hi ? 'लिस्टेड कीमतें' : 'listed prices'] : []),
    ...(homes.some((p) => p.bedrooms === 2 && priced(p)) ? [hi ? '2 BHK की कीमतें' : '2 BHK listed prices'] : []),
    ...(homes.length && !homes.some(priced) ? [hi ? 'लिस्टिंग' : 'listings'] : []),
  ];
  if (!parts.length) return null;
  const t = `${name}, ${city}: ${parts.join(', ')} (${month})`;
  return t.length <= 68 ? t : null;
}

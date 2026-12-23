/**
 * Locality helpers that need none of the locality data. Pages that only build a
 * slug or check a name import this file, so they don't load the larger
 * overview index that `data.ts` reads. Every cold start of a Worker
 * route that imports `data.ts` parses that file inside the request's CPU time.
 */
import { displayName, isGeneratedSeedName, isScrapedName as isScrapedNameOf, isThinLocalityName } from './thin.ts';

export { displayName };

export type Locality = {
  name: string;
  slug: string;
  city: string;
  entityType: string;
  type: string;
  parentLocality?: string;
  geo?: { lat: number; lng: number } | null;
  seo?: { title?: string; description?: string; keywords?: string };
  description?: string;
  contentBlocks?: { overview?: string; connectivity?: string; marketSignals?: string; nearby?: string[] };
  aliases?: string[];
};

export const citySlug = (city: string) => {
  const c = city.trim().toLowerCase();
  return c === 'gurugram' ? 'gurgaon' : c.replace(/\s+/g, '-');
};

/** Canonical URL slug: "{slug}-{city}". */
export const localitySlug = (l: Pick<Locality, 'slug' | 'city'>) => `${l.slug}-${citySlug(l.city)}`;

/**
 * Names scraped from search pages: "projects in dlf phase 1". 462 of the 3,215 entries are like this
 * (444 are localities), 289 have a real twin in the same city ("dlf phase 1"; src/data/locality-redirects.json).
 * Pages exist for all of them (their URLs are old and indexed); see isThinLocality for how they are treated.
 */
export const isScrapedName = (l: Pick<Locality, 'name'>) => isScrapedNameOf(l.name);

/**
 * Entries that the old site's seed script made up (scripts/generate_localities.js of the old repo: loops over
 * sector numbers and random "adjective + noun" names, "to reach 1000+"). 710 of the 3,215 entries match, and
 * their overview text is one template. No source backs them. Pages exist for all of them; this lets a caller
 * treat them as unverified (noindex, out of the sitemap, or removed once the owner decides).
 */
export const isGeneratedSeed = (l: Pick<Locality, 'name'>) => isGeneratedSeedName(l.name);

/**
 * Thin rows: scraped or seed-invented (owner decision 2026-09-29). Their pages still answer 200 (or 301 to the
 * real twin, see src/data/locality-redirects.json) but carry noindex and are not listed or linked anywhere,
 * including the sitemap. Undo: make this return false.
 */
export const isThinLocality = (l: Pick<Locality, 'name'>) => isThinLocalityName(l.name);

/** A locality page is noindex when the place is unknown or thin. Shared by the page and the intent page. */
export const isNoindexLocality = (l: Pick<Locality, 'name'> | null | undefined) => !l || isThinLocality(l);

/** Entity types that get /buy and /rent intent pages (as in the old sitemap). */
export const INTENT_TYPES = new Set(['society', 'project', 'locality', 'sector', 'township', 'phase']);

export const TYPE_LABEL: Record<string, [string, string]> = {
  project: ['Project', 'प्रोजेक्ट'],
  sector: ['Sector', 'सेक्टर'],
  locality: ['Locality', 'लोकेलिटी'],
  society: ['Society', 'सोसाइटी'],
  village: ['Village', 'गाँव'],
  road: ['Road', 'रोड'],
  township: ['Township', 'टाउनशिप'],
  phase: ['Phase', 'फ़ेज़'],
};

/** Listing query for an entity: localities, sectors and phases match the locality field, others match by text. */
export function listingMatch(l: Pick<Locality, 'entityType' | 'name'>): { locality?: string; q?: string } {
  return l.entityType === 'locality' || l.entityType === 'sector' || l.entityType === 'phase' ? { locality: displayName(l.name) } : { q: displayName(l.name) };
}

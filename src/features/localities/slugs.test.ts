import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { citySlug, isNoindexLocality, isThinLocality, localitySlug } from './slugs';

describe('slugs', () => {
  it('maps city names to URL slugs', () => {
    expect(citySlug('Gurugram')).toBe('gurgaon');
    expect(citySlug(' New Delhi ')).toBe('new-delhi');
  });

  it('builds the canonical locality slug', () => {
    expect(localitySlug({ slug: 'dlf-phase-1', city: 'Gurugram' })).toBe('dlf-phase-1-gurgaon');
  });

  it('treats scraped and seed-invented names as thin, and unknown places as noindex', () => {
    expect(isThinLocality({ name: 'projects in dlf phase 1' })).toBe(true);
    expect(isThinLocality({ name: 'HUDA Sector 12' })).toBe(true);
    expect(isThinLocality({ name: 'DLF Phase 1' })).toBe(false);
    expect(isNoindexLocality(null)).toBe(true);
  });
});

/**
 * Property pages must not load features/localities/data.ts: it reads the 3.9 MB localities.json, and on Cloudflare
 * Workers every cold start of a route that imports it parses that file inside the request's CPU time.
 */
describe('property pages stay off the locality data', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
  const files = [...walk('src/features/property'), ...walk('src/pages/property'), 'src/features/localities/ListedPlaces.astro', 'src/features/localities/DirectoryList.astro', 'src/features/localities/LocalityIntentPage.astro'].filter(
    (f) => /\.(ts|tsx|astro)$/.test(f) && !/\.test\./.test(f),
  );

  it('no property page module imports localities/data or localities.json', () => {
    const offenders = files.filter((f) => /localities\/data['"]|from ['"]\.\/data['"]|localities\.json/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

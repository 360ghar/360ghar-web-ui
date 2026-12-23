import { mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INTENT_TYPES, isThinLocality, localitySlug } from '../src/features/localities/slugs.ts';

const size = 128;
// Include hot routes and regression cases, then sample across city and entity type.
const anchors = ['sector-69', 'sector-97', 'tdi-city', 'sector-54', 'sector-56', 'palam-vihar', 'dlf-phase-1'].map((s) => s + '-gurgaon');

export function pilotSlugs(rows) {
  const slugs = new Set(rows
    .filter((l) => !isThinLocality(l) && INTENT_TYPES.has(l.entityType) && /^[a-z0-9-]+$/.test(localitySlug(l)))
    .sort((a, b) => a.city.localeCompare(b.city) || a.entityType.localeCompare(b.entityType) || a.slug.localeCompare(b.slug))
    .map(localitySlug));
  const selected = anchors.filter((s) => slugs.delete(s));
  const pool = [...slugs];
  const n = Math.min(size - selected.length, pool.length);
  for (let i = 0; i < n; i++) selected.push(pool[Math.floor(i * pool.length / n)]);
  return selected;
}

export function* pilotLayouts(rows) {
  for (const slug of pilotSlugs(rows)) {
    for (const locale of ['en', 'hi']) {
      for (const intent of ['buy', 'rent']) {
        const path = (locale === 'hi' ? '/hi' : '') + '/locality/' + slug + '/' + intent;
        yield { path, asset: join('layout-data', locale, slug, intent + '.bin') };
      }
    }
  }
}

// Keep pre-rendered output off all canonical and HTML routes. The Worker
// streams these bytes only after a live search confirms an exact match.
export function moveLayouts(client) {
  const root = fileURLToPath(client);
  const rows = JSON.parse(readFileSync(new URL('../src/data/localities.json', import.meta.url), 'utf8'));
  for (const { path, asset } of pilotLayouts(rows)) {
    mkdirSync(dirname(join(root, asset)), { recursive: true });
    renameSync(join(root, path.replace('/locality/', '/locality-layout/') + '.html'), join(root, asset));
  }
}

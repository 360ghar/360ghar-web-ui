import { pilotSlugs } from './locality-pilot.mjs';
import { listingMatch, localitySlug } from '../src/features/localities/slugs.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Each route gets only the rows and fields it needs. Generated from
// localities.json on every build, including Vitest and dev.
export function localityIndex() {
  const pilot = 'virtual:locality-pilot';
  const id = 'virtual:locality-index';
  const overview = 'virtual:locality-overview';
  const source = fileURLToPath(new URL('../src/data/localities.json', import.meta.url));
  return {
    name: 'locality-index',
    resolveId(name) {
      if (name === id || name === overview || name === pilot) return '\0' + name;
    },
    load(name) {
      if (name !== '\0' + id && name !== '\0' + overview && name !== '\0' + pilot) return;
      this.addWatchFile(source);
      const rows = JSON.parse(readFileSync(source, 'utf8'));
      if (name === '\0' + pilot) {
        // The Worker can decide eligibility without parsing the whole catalogue.
        const bySlug = new Map(rows.map((l) => [localitySlug(l), l]));
        const matches = Object.fromEntries(pilotSlugs(rows).map((s) => [s, listingMatch(bySlug.get(s))]));
        return 'export const places = ' + JSON.stringify(matches) + '; export const year = ' + new Date().getUTCFullYear();
      }
      if (name === '\0' + overview) {
        // Keep only the fields used by the overview, directory, listings and feeds.
        // Compute candidate order here. Thin-row policy and popular fallbacks
        // still live in data.ts and apply identically to every requested count.
        const names = rows.map((l) => l.name.toLowerCase());
        const groups = [];
        const ids = new Map();
        const group = (indices) => {
          const key = indices.join(',');
          if (!ids.has(key)) ids.set(key, groups.push(indices) - 1);
          return ids.get(key);
        };
        const places = rows.map(({ name, slug, city, entityType, type, aliases, parentLocality }) => {
          const prefix = name.toLowerCase().split(/\s+/).slice(0, 2).join(' ');
          const usePrefix = prefix.includes(' ') && !/^\d/.test(prefix);
          const siblings = [], similar = [];
          for (let i = 0; i < rows.length; i++) {
            if (rows[i].city !== city) continue;
            if (parentLocality && rows[i].parentLocality === parentLocality) siblings.push(i);
            if (usePrefix && (names[i] === prefix || names[i].startsWith(prefix + ' '))) similar.push(i);
          }
          return { name, slug, city, entityType, type, aliases, neighbors: [group(siblings), group(similar)] };
        });
        return 'export default JSON.parse(' + JSON.stringify(JSON.stringify({ places, groups })) + ')';
      }
      const full = Object.create(null);
      const bare = Object.create(null);
      const places = rows.map(({ name, slug, city, entityType }, i) => {
        full[localitySlug({ slug, city })] = i;
        bare[slug] ??= i;
        return [name, slug, city, entityType];
      });
      // JSON.parse avoids thousands of JS object initializers in the Worker.
      return 'export default JSON.parse(' + JSON.stringify(JSON.stringify({ full, bare, places })) + ')';
    },
  };
}

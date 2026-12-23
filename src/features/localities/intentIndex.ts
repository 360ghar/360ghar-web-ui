import index from 'virtual:locality-index';
import { localitySlug } from './slugs';

function lookup(map: Record<string, number>, key: string) {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

export function resolveIntent(raw: string) {
  const key = raw.toLowerCase();
  const exact = lookup(index.full, key);
  const id = exact ?? lookup(index.bare, key) ?? (key.endsWith('-gurgaon') ? lookup(index.bare, key.slice(0, -8)) : undefined);
  if (id === undefined) return null;
  const [name, slug, city, entityType] = index.places[id]!;
  const locality = { name, slug, city, entityType };
  return { locality, redirect: exact === undefined ? localitySlug(locality) : null };
}

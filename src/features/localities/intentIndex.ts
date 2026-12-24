import index from 'virtual:locality-index';
import { own } from '@/lib/own';
import { localitySlug } from './slugs';

export function resolveIntent(raw: string) {
  const key = raw.toLowerCase();
  const exact = own(index.full, key);
  const id = exact ?? own(index.bare, key) ?? (key.endsWith('-gurgaon') ? own(index.bare, key.slice(0, -8)) : undefined);
  if (id === undefined) return null;
  const [name, slug, city, entityType] = index.places[id]!;
  const locality = { name, slug, city, entityType };
  return { locality, redirect: exact === undefined ? localitySlug(locality) : null };
}

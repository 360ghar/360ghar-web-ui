import { api } from '@/lib/api/client';
import type { Locale } from '@/lib/i18n/locale';

type Entity = 'property' | 'locality';
const key = (entity: Entity, slug: string, locale: Locale) => entity + ':' + locale + ':' + slug;

// Only a fresh, complete, public snapshot can establish absence. Never turn
// partial results, disabled content, or an upstream outage into a negative hit.
async function readManifest() {
  const { data, response } = await api.GET('/api/v1/content/manifest', {
    signal: AbortSignal.timeout(600),
  });
  const policy = response.headers.get('cache-control') ?? '';
  const maxAge = policy.match(/(?:^|,)\s*s-maxage=(\d+)/i) ?? policy.match(/(?:^|,)\s*max-age=(\d+)/i);
  const age = Number(response.headers.get('age') ?? 0);
  const remaining = maxAge ? Number(maxAge[1]) - age : 0;
  const varies = response.headers.get('vary')?.toLowerCase().split(',').some((v) => !['authorization', 'accept-encoding'].includes(v.trim()));
  const fresh = Number.isFinite(age) && age >= 0 && remaining > 0 && !varies;
  if (!fresh || !/(?:^|,)\s*public\s*(?:,|$)/i.test(policy) || !data || data.truncated !== false || !Array.isArray(data.items) ||
      /no-store|private|no-cache/i.test(policy) || response.headers.has('set-cookie')) {
    throw new Error('Content manifest unavailable');
  }
  const keys = new Set<string>();
  for (const row of data.items) {
    if (!['property', 'locality'].includes(row.entity_type) || !['en', 'hi'].includes(row.locale) || typeof row.slug !== 'string' || !row.slug) {
      throw new Error('Invalid content manifest');
    }
    keys.add(key(row.entity_type, row.slug, row.locale));
  }
  return { keys, until: Date.now() + Math.min(30, remaining) * 1000 };
}

type Snapshot = { keys: Set<string> | null; until: number };
let snapshot: Snapshot | undefined;
let pending: Promise<Snapshot> | undefined;

async function currentManifest() {
  if (snapshot && Date.now() < snapshot.until) return snapshot;
  // During an outage, pause only manifest probes. Individual reads continue.
  pending ??= readManifest()
    .catch(() => ({ keys: null, until: Date.now() + 10_000 }))
    .then((result) => {
      snapshot = result;
      pending = undefined;
      return result;
    });
  return pending;
}

export async function knownMissing(entity: Entity, slug: string, locale: Locale) {
  const { keys } = await currentManifest();
  return keys !== null && !keys.has(key(entity, slug, locale));
}

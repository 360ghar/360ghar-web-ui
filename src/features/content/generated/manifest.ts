import { api } from '@/lib/api/client';
import { memo } from '@/lib/memo';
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
  const fresh = maxAge && Number(maxAge[1]) - Number(response.headers.get('age') ?? 0) >= 30;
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
  return keys;
}

export async function knownMissing(entity: Entity, slug: string, locale: Locale) {
  try {
    const keys = await memo('content-manifest', 30_000, readManifest);
    return !keys.has(key(entity, slug, locale));
  } catch {
    return false;
  }
}

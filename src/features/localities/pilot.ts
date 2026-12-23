import { env } from 'cloudflare:workers';
import { places, year } from 'virtual:locality-pilot';
import { parseFilters } from '@/features/search/filters';
import { loadFirstPage, type FirstPage } from '@/features/search/load';
import { cachePage } from '@/lib/cache';
import { SECURITY_HEADERS } from '@/lib/securityHeaders';
import type { Locale } from '@/lib/i18n/locale';
import { requestPages } from './requestPages';
import amenities from './pilotAmenities.json';

// Only a confirmed empty result with the exact form options used at build
// time is interchangeable with these bytes. Never use a snapshot on failure.
export function matchesLayout(first: FirstPage) {
  const page = first.page;
  return first.error === null && page !== null && page.total === 0 && page.items.length === 0
    && page.limit === 12 && page.has_more === false && page.next_cursor === null
    && first.amenities.length === amenities.length && amenities.length > 0
    && amenities.every(({ id, title }, i) => first.amenities[i]?.id === id && first.amenities[i]?.title === title);
}

async function layout(slug: string, intent: 'buy' | 'rent', locale: Locale) {
  try {
    const asset = await env.ASSETS.fetch(`https://360ghar.com/layout-data/${locale}/${slug}/${intent}.bin`);
    if (asset.status !== 200 || !asset.body || !asset.headers.get('content-type')?.startsWith('application/octet-stream')) return null;
    // Asset validators and noindex belong only to the binary file.
    const headers = new Headers(SECURITY_HEADERS);
    cachePage({ response: { headers } }, 'hour');
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('X-Locality-Render', 'pilot');
    return new Response(asset.body, { headers });
  } catch {
    return null;
  }
}

export async function pilotOrRender(request: Request, slug: string, intent: 'buy' | 'rent', locale: Locale, render: () => Promise<Response>) {
  // Do not serve a prior year's footer.
  if (new Date().getUTCFullYear() !== year) return render();
  const first = await loadFirstPage({ ...parseFilters(new URLSearchParams()), purpose: intent, ...places[slug] });
  if (matchesLayout(first)) {
    const asset = await layout(slug, intent, locale);
    if (asset) return asset;
  }
  requestPages.set(request, first);
  try {
    return await render();
  } finally {
    requestPages.delete(request);
  }
}

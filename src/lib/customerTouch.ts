// Preserve only campaign labels during the unauthenticated part of this tab.
// Never retain a URL, identity, free-text search, cookie or access token.
const key = 'customer-attribution-v1';
type Attribution = Record<string, string>;

export function measurementAllowed() {
  return (
    typeof window !== 'undefined' &&
    import.meta.env.PROD &&
    navigator.doNotTrack !== '1' &&
    !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
  );
}

export function landing(url: URL, referrer: string): Attribution {
  const tags: Attribution = {};
  for (const field of ['source', 'medium', 'campaign', 'content', 'referral']) {
    const value = url.searchParams.get(field === 'referral' ? 'ref' : 'utm_' + field)?.trim();
    // Require a short campaign slug. Never keep prose, phone-like codes or search terms.
    if (value && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value) &&
        value.replace(/\D/g, '').length < 7) tags[field] = value;
  }
  const host = referrer ? new URL(referrer).hostname : '';
  const channel = host !== url.hostname && [
    'google.com',
    'google.co.in',
    'bing.com',
    'instagram.com',
    'facebook.com',
    'whatsapp.com',
    't.co',
  ].find((domain) => host === domain || host.endsWith('.' + domain));
  const section = url.pathname
    .split('/')
    .filter(Boolean)
    .filter((part) => part !== 'hi')[0];
  const page = !section
    ? 'Home'
    : /^(properties|property|search|buy|rent|flatmates|tours|pg|dashboard|blog|stays|login|register|projects|data-hub)$/.test(
          section,
        )
      ? section
      : 'Other';
  return {
    ...tags,
    landing: page,
    source:
      tags.source ||
      (url.searchParams.has('gclid')
        ? 'Google Ads'
        : tags.referral
          ? 'Referral'
          : channel || (host && host !== url.hostname ? 'External' : 'Unknown')),
  };
}

export function isAuthReturn(url: URL) {
  return /(^|\/)(oauth|callback)(\/|$)/i.test(url.pathname) ||
    ['code','access_token','refresh_token','token_hash','error_description','provider_token'].some(k => url.searchParams.has(k) || new URLSearchParams(url.hash.slice(1)).has(k));
}

export function hasAttribution(tags: Attribution): boolean {
  return tags.source !== 'Unknown' || Boolean(tags.campaign || tags.medium || tags.content || tags.referral);
}

const sentKey = key + '-sent';
const lastKey = key + '-campaign';

// Reloading a tab should retry an interrupted send. Persist only acknowledged events.
let epoch = 0;
const ownerKey = key + '-scope';
let pending: {signature: string} | undefined;

export function clearSessionTouch() {
  epoch++;
  pending = undefined;
  try {
    sessionStorage.removeItem(ownerKey);
    sessionStorage.removeItem(key);
    sessionStorage.removeItem(sentKey);
    sessionStorage.removeItem(lastKey);
  } catch { /* Storage is optional. */ }
}

export function captureLanding() {
  if (!measurementAllowed()) return;
  try {
    const url = new URL(location.href);
    if (isAuthReturn(url)) return;
    const tags = landing(url, document.referrer);
    const previous = JSON.parse(sessionStorage.getItem(key) || 'null');
    const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
    const explicit = tags.campaign || tags.medium || tags.content || tags.referral ||
      url.searchParams.has('gclid') || url.searchParams.get('utm_source')?.trim() === tags.source;
    // Reloads can retain an earlier site's referrer after internal navigation.
    if (navigation?.type === 'reload' && !explicit) return;
    if (!(previous?.expires > Date.now()) || explicit || hasAttribution(tags)) {
      sessionStorage.setItem(key, JSON.stringify({ tags, expires: Date.now() + 1800000 }));
    }
  } catch {
    /* Storage is optional. */
  }
}

export async function recordSession(account: string, send: (tags: Attribution) => Promise<unknown>) {
  if (!measurementAllowed()) return;
  try {
    const start = epoch;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(account));
    if (start !== epoch) return;
    const owner = Array.from(new Uint8Array(hash)).join('.');
    const value = sessionStorage.getItem(key);
    const saved = value ? JSON.parse(value) : null;
    const tags = saved?.expires > Date.now() ? saved.tags : { source: 'Unknown' };
    const signature = JSON.stringify([owner, tags]);
    if (sessionStorage.getItem(ownerKey) === owner && Number(sessionStorage.getItem(sentKey)) > Date.now() &&
        (!hasAttribution(tags) || signature === sessionStorage.getItem(lastKey))) {
      sessionStorage.removeItem(key);
      return;
    }
    if (pending?.signature === signature) return;
    const attempt = { signature };
    pending = attempt;
    try {
      const result = await send(tags);
      if (pending !== attempt) return;
      if (result && typeof result === 'object' && 'response' in result &&
          result.response instanceof Response && !result.response.ok) return;
      sessionStorage.setItem(ownerKey, owner);
      sessionStorage.setItem(lastKey, signature);
      sessionStorage.setItem(sentKey, String(Date.now() + 1800000));
      if (sessionStorage.getItem(key) === value) sessionStorage.removeItem(key);
    } finally {
      if (pending === attempt) pending = undefined;
    }
  } catch {
    /* Retain unexpired attribution for the next authenticated attempt. */
  }
}

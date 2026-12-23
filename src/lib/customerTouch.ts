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
    if (value && /^[\w .+-]{1,80}$/.test(value) && value.replace(/\D/g, '').length < 8) tags[field] = value;
  }
  const host = referrer ? new URL(referrer).hostname : '';
  const channel = [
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

export function clearSessionTouch() {
  try {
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
    if (!(previous?.expires > Date.now()) || tags.campaign || tags.medium || tags.content || tags.referral || url.searchParams.has('gclid') || url.searchParams.has('utm_source')) {
      sessionStorage.setItem(key, JSON.stringify({ tags, expires: Date.now() + 1800000 }));
    }
  } catch {
    /* Storage is optional. */
  }
}

export function recordSession(send: (tags: Attribution) => Promise<unknown>) {
  if (!measurementAllowed()) return;
  try {
    const value = sessionStorage.getItem(key);
    const saved = value ? JSON.parse(value) : null;
    const tags = saved?.expires > Date.now() ? saved.tags : { source: 'Unknown' };
    const signature = JSON.stringify(tags);
    if (Number(sessionStorage.getItem(sentKey)) > Date.now() &&
        (!hasAttribution(tags) || signature === sessionStorage.getItem(lastKey))) {
      sessionStorage.removeItem(key);
      return;
    }
    const marker = String(Date.now() + 1800000);
    sessionStorage.setItem(sentKey, marker);
    sessionStorage.setItem(lastKey, signature);
    sessionStorage.removeItem(key);
    void send(tags).then(result => {
      if (result && typeof result === 'object' && 'response' in result &&
          result.response instanceof Response && !result.response.ok) throw new Error('Event rejected');
    }).catch(() => {
      if (sessionStorage.getItem(sentKey) !== marker || sessionStorage.getItem(lastKey) !== signature) return;
      sessionStorage.removeItem(sentKey);
      sessionStorage.removeItem(lastKey);
      if (value && saved?.expires > Date.now() && !sessionStorage.getItem(key)) sessionStorage.setItem(key, value);
    }).catch(() => undefined);
  } catch {
    /* Measurement must not block authentication. */
  }
}

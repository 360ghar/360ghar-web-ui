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
  for (const field of ['source', 'medium', 'campaign', 'term', 'content', 'referral']) {
    const value = url.searchParams.get(field === 'referral' ? 'ref' : 'utm_' + field)?.trim();
    if (value && /^[\w .+-]{1,80}$/.test(value) && !/\d{8}/.test(value)) tags[field] = value;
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

export function captureLanding() {
  if (!measurementAllowed()) return;
  try {
    const tags = landing(new URL(location.href), document.referrer);
    if (!sessionStorage.getItem(key) || tags.source !== 'Unknown') {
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
    sessionStorage.removeItem(key);
    const tags = saved?.expires > Date.now() ? saved.tags : { source: 'Unknown' };
    void send(tags).catch(() => undefined);
  } catch {
    /* Measurement must not block authentication. */
  }
}

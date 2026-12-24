import { isDate } from './dates';

// Preserve only campaign labels during the unauthenticated part of this tab.
// No raw account IDs, URLs, free-text searches, cookies or access tokens.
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

// These names pass the backend's label check, the hosts do not.
const assistants: Record<string, string> = {
  'chatgpt.com': 'ChatGPT',
  'chat.openai.com': 'ChatGPT',
  'perplexity.ai': 'Perplexity',
  'claude.ai': 'Claude',
  'gemini.google.com': 'Gemini',
  'copilot.microsoft.com': 'Copilot',
};

function assistant(host: string): string | undefined {
  return Object.entries(assistants).find(([domain]) => host === domain || host.endsWith('.' + domain))?.[1];
}

/** The assistant named in `utm_source`: ChatGPT tags its links with utm_source=chatgpt.com. */
const taggedAssistant = (url: URL) => assistant((url.searchParams.get('utm_source') ?? '').trim().toLowerCase());

/** "diwali-2026-12-24": the date holds more digits than other labels may, so it must be a real day. */
const isDatedCampaign = (value: string) => /^[A-Za-z_-]+20\d{2}-\d{2}-\d{2}$/.test(value) && isDate(value.slice(-10));

export function landing(url: URL, referrer: string): Attribution {
  const tags: Attribution = {};
  for (const field of ['source', 'medium', 'campaign', 'content', 'referral']) {
    const value = url.searchParams.get(field === 'referral' ? 'ref' : 'utm_' + field)?.trim();
    // Require a short campaign slug. Never keep prose, phone-like codes or search terms.
    if (value && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value) &&
        (value.replace(/\D/g, '').length < 7 || (field === 'campaign' && isDatedCampaign(value)))) tags[field] = value;
  }
  const tagged = taggedAssistant(url);
  if (tagged) tags.source = tagged;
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
          : assistant(host) || channel || (host && host !== url.hostname ? 'External' : 'Unknown')),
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

const windowMs = 30 * 60 * 1000;
let cleanupTimer: ReturnType<typeof setTimeout> | undefined;

function expireStoredData() {
  clearTimeout(cleanupTimer);
  const now = Date.now();
  let next = Infinity;
  const sent = Number(sessionStorage.getItem(sentKey));
  if (sent > now && sent <= now + windowMs) {
    next = sent;
  } else {
    sessionStorage.removeItem(sentKey);
    sessionStorage.removeItem(lastKey);
    sessionStorage.removeItem(ownerKey);
  }
  const value = sessionStorage.getItem(key);
  if (value) {
    let expires = 0;
    try { expires = Number(JSON.parse(value)?.expires); } catch { /* Discard invalid data. */ }
    if (expires > now && expires <= now + windowMs) next = Math.min(next, expires);
    else sessionStorage.removeItem(key);
  }
  if (Number.isFinite(next)) {
    cleanupTimer = setTimeout(() => {
      try { expireStoredData(); } catch { /* Storage unavailable. */ }
    }, next - now);
  }
}

export function clearSessionTouch() {
  clearTimeout(cleanupTimer);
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
  if (!measurementAllowed()) { clearSessionTouch(); return; }
  try {
    expireStoredData();
    const url = new URL(location.href);
    if (isAuthReturn(url)) return;
    const previous = JSON.parse(sessionStorage.getItem(key) || 'null');
    const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
    const reload = navigation?.type === 'reload';
    const tags = landing(url, reload ? '' : document.referrer);
    const explicit = tags.campaign || tags.medium || tags.content || tags.referral ||
      url.searchParams.has('gclid') || taggedAssistant(url) || url.searchParams.get('utm_source')?.trim() === tags.source;
    // Reloads can retain an earlier site's referrer after internal navigation.
    if (reload && !explicit && previous) return;
    if (!(previous?.expires > Date.now()) || explicit || hasAttribution(tags)) {
      sessionStorage.setItem(key, JSON.stringify({ tags, expires: Date.now() + windowMs }));
      expireStoredData();
    }
  } catch {
    /* Storage is optional. */
  }
}

export async function recordSession(account: string, send: (tags: Attribution) => Promise<unknown>) {
  if (!measurementAllowed()) { clearSessionTouch(); return; }
  try {
    expireStoredData();
    const start = epoch;
    const scope = async (expires: number) => {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(expires + ':' + account));
      return Array.from(new Uint8Array(hash)).join('.');
    };
    const previousExpiry = Number(sessionStorage.getItem(sentKey));
    const owner = previousExpiry ? await scope(previousExpiry) : null;
    if (start !== epoch) return;
    const value = sessionStorage.getItem(key);
    const saved = value ? JSON.parse(value) : null;
    const tags = saved?.expires > Date.now() ? saved.tags : { source: 'Unknown' };
    const encoded = new TextEncoder().encode(JSON.stringify(tags));
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    if (start !== epoch) return;
    const signature = Array.from(new Uint8Array(digest)).join('.');
    if (owner && sessionStorage.getItem(ownerKey) === owner && previousExpiry > Date.now() &&
        (!hasAttribution(tags) || signature === sessionStorage.getItem(lastKey))) {
      sessionStorage.removeItem(key);
      return;
    }
    const attemptKey = account + ':' + signature;
    if (pending?.signature === attemptKey) return;
    const attempt = { signature: attemptKey };
    pending = attempt;
    try {
      const result = await send(tags);
      if (pending !== attempt) return;
      if (result && typeof result === 'object' && 'response' in result &&
          result.response instanceof Response && !result.response.ok) return;
      const expires = Date.now() + windowMs;
      const deliveredScope = await scope(expires);
      if (pending !== attempt) return;
      sessionStorage.setItem(ownerKey, deliveredScope);
      sessionStorage.setItem(lastKey, signature);
      sessionStorage.setItem(sentKey, String(expires));
      if (sessionStorage.getItem(key) === value) sessionStorage.removeItem(key);
      expireStoredData();
    } finally {
      if (pending === attempt) pending = undefined;
    }
  } catch {
    /* Retain unexpired attribution for the next authenticated attempt. */
  }
}

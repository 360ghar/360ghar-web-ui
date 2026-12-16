/**
 * Links to the 360 Tours app: the "Create 360 tour" universal link and the store pages.
 *
 * The create link is the fixed universal link https://api.360ghar.com/tours/create/{propertyId}, with `new` when there
 * is no property. Its origin is a constant, not the site API base, because the universal link must always point at
 * the API host. The web uses only this https link in a plain anchor, never the app's custom scheme.
 *
 * The store page URLs come from build-time env vars. A value that is empty, is not https, or is on the wrong host
 * becomes null, and the UI hides that badge.
 *
 * Pure functions only: no DOM globals, so server code, islands and page scripts can all import this file.
 */

export const TOURS_CREATE_BASE = 'https://api.360ghar.com/tours/create';

/** `${TOURS_CREATE_BASE}/${id}` for a positive safe integer id, else `${TOURS_CREATE_BASE}/new`. */
export function createTourUrl(propertyId?: number | null): string {
  const id = propertyId ?? null;
  return id !== null && Number.isSafeInteger(id) && id > 0 ? `${TOURS_CREATE_BASE}/${id}` : `${TOURS_CREATE_BASE}/new`;
}

export type ToursStoreLinks = { ios: string | null; android: string | null };

export type ToursStoreEnv = { PUBLIC_TOURS_APP_STORE_URL?: string; PUBLIC_TOURS_PLAY_STORE_URL?: string };

/** The trimmed value when it parses as an https: URL with exactly this hostname, else null. */
function storeUrl(raw: string | undefined, hostname: string): string | null {
  const url = raw?.trim();
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === hostname ? url : null;
  } catch {
    return null;
  }
}

/** Trims each value. Keeps ios only as an https: URL on apps.apple.com, android only as an https: URL on play.google.com. Else null. */
export function readToursStoreLinks(env: ToursStoreEnv): ToursStoreLinks {
  return {
    ios: storeUrl(env.PUBLIC_TOURS_APP_STORE_URL, 'apps.apple.com'),
    android: storeUrl(env.PUBLIC_TOURS_PLAY_STORE_URL, 'play.google.com'),
  };
}

/** Read once from the two PUBLIC_ vars, named one by one so that Vite inlines only them. A change needs a rebuild. */
export const TOURS_STORE_LINKS: ToursStoreLinks = readToursStoreLinks({
  PUBLIC_TOURS_APP_STORE_URL: import.meta.env.PUBLIC_TOURS_APP_STORE_URL,
  PUBLIC_TOURS_PLAY_STORE_URL: import.meta.env.PUBLIC_TOURS_PLAY_STORE_URL,
});

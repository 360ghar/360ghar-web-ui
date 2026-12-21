/**
 * The store page links of the 360 Tours app, read from the two build-time env vars. A value that is empty, is not
 * https, or is on the wrong host becomes null, and the UI hides that badge.
 *
 * No import.meta.env here: the e2e specs import this file in Node to know which badges the dev server shows.
 */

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

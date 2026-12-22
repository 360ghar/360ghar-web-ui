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

import { readToursStoreLinks, type ToursStoreLinks } from './storeLinks';

export const TOURS_CREATE_BASE = 'https://api.360ghar.com/tours/create';

/** `${TOURS_CREATE_BASE}/${id}` for a positive safe integer id, else `${TOURS_CREATE_BASE}/new`. */
export function createTourUrl(propertyId?: number | null): string {
  const id = propertyId ?? null;
  return id !== null && Number.isSafeInteger(id) && id > 0 ? `${TOURS_CREATE_BASE}/${id}` : `${TOURS_CREATE_BASE}/new`;
}

export { readToursStoreLinks, type ToursStoreEnv, type ToursStoreLinks } from './storeLinks';

/** Read once from the two PUBLIC_ vars, named one by one so that Vite inlines only them. A change needs a rebuild. */
export const TOURS_STORE_LINKS: ToursStoreLinks = readToursStoreLinks({
  PUBLIC_TOURS_APP_STORE_URL: import.meta.env.PUBLIC_TOURS_APP_STORE_URL,
  PUBLIC_TOURS_PLAY_STORE_URL: import.meta.env.PUBLIC_TOURS_PLAY_STORE_URL,
});

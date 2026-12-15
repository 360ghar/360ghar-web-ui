/**
 * The tour frame contract for 360ghar.com. A property's `virtual_tour_url` is shown in an iframe in the gallery
 * (`TourFrame` in ./TourEmbed) and on /property/:id/virtual-tour (the page script calls `applyTourFrame`).
 *
 * A 360 Tours embed (https://tours.360ghar.com/embed/{tourId}) gets the same allow, sandbox and referrer policy as
 * the official embed code (360-tours/web/src/utils/embedCode.ts). Tours on other hosts (for example Kuula) get the
 * same allow and referrer policy, but no sandbox, because their needs are not known.
 *
 * Pure functions only: no DOM globals, so server code, islands and page scripts can all import this file.
 */

export const TOURS_ORIGIN = 'https://tours.360ghar.com';

/** Same literal as EMBED_IFRAME_ALLOW in 360-tours/web/src/utils/embedCode.ts. */
export const TOUR_FRAME_ALLOW = 'fullscreen; xr-spatial-tracking; accelerometer; gyroscope';

/** Same literal as EMBED_IFRAME_SANDBOX. Applied to tours.360ghar.com embeds only. */
export const TOURS_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms';

/** Same literal as EMBED_IFRAME_REFERRER_POLICY. */
export const TOUR_FRAME_REFERRER_POLICY = 'strict-origin-when-cross-origin';

const TOUR_ID = /^\/embed\/([A-Za-z0-9_-]{1,64})\/?$/;

/** The parsed URL, or null when it does not parse. */
function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** The trimmed URL when it parses and its protocol is https:, else null. */
export function safeTourUrl(raw: string | null | undefined): string | null {
  const url = raw?.trim();
  if (!url) return null;
  return parse(url)?.protocol === 'https:' ? url : null;
}

/** A copy of p with virtual_tour_url passed through safeTourUrl (same object when nothing changes). */
export function withSafeTour<T extends { virtual_tour_url?: string | null }>(p: T): T {
  const raw = p.virtual_tour_url;
  if (raw === null || raw === undefined) return p;
  const safe = safeTourUrl(raw);
  return safe === raw ? p : { ...p, virtual_tour_url: safe };
}

/**
 * The tour id of https://tours.360ghar.com/embed/{tourId}: exact origin (no other host, subdomain or port), one path
 * segment, optional trailing slash, any query or hash; the id matches /^[A-Za-z0-9_-]{1,64}$/. Else null.
 */
export function toursTourId(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = parse(url);
  if (!u || u.origin !== TOURS_ORIGIN) return null;
  return TOUR_ID.exec(u.pathname)?.[1] ?? null;
}

export type TourFrameAttrs = {
  src: string;
  allow: string;
  referrerPolicy: typeof TOUR_FRAME_REFERRER_POLICY;
  sandbox: string | null;
};

/** The iframe attributes for a tour URL. sandbox is TOURS_EMBED_SANDBOX for a tours embed URL, null for other hosts. */
export function tourFrameAttrs(url: string): TourFrameAttrs {
  return {
    src: url,
    allow: TOUR_FRAME_ALLOW,
    referrerPolicy: TOUR_FRAME_REFERRER_POLICY,
    sandbox: toursTourId(url) === null ? null : TOURS_EMBED_SANDBOX,
  };
}

/** "Open in a new tab" target: https://tours.360ghar.com/view/{tourId} for a tours embed URL, else the URL unchanged. */
export function tourOpenUrl(url: string): string {
  const id = toursTourId(url);
  return id === null ? url : `${TOURS_ORIGIN}/view/${id}`;
}

/** The iframe members that applyTourFrame writes. HTMLIFrameElement matches this type. Tests use a plain object. */
export type TourFrameTarget = {
  src: string;
  title: string;
  allow: string;
  referrerPolicy: string;
  allowFullscreen: boolean;
  setAttribute(name: string, value: string): void;
};

/**
 * Writes tourFrameAttrs(url) to el: the sandbox (only for a tours embed), allow, referrerPolicy, title and
 * allowFullscreen = true, then src last. Calls el.setAttribute('sandbox', ...) only when attrs.sandbox is not null,
 * and makes no other setAttribute call. Call it before the frame goes into the document, so that the first load of
 * the frame already has the sandbox and the permissions. It does not throw for '' or a URL that does not parse.
 */
export function applyTourFrame(el: TourFrameTarget, url: string, title: string): void {
  const attrs = tourFrameAttrs(url);
  if (attrs.sandbox !== null) el.setAttribute('sandbox', attrs.sandbox);
  el.allow = attrs.allow;
  el.referrerPolicy = attrs.referrerPolicy;
  el.title = title;
  el.allowFullscreen = true;
  el.src = attrs.src;
}

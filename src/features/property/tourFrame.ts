/**
 * The tour frame contract for 360ghar.com. A property's `virtual_tour_url` is shown in an iframe in the gallery
 * (`TourFrame` in ./TourEmbed) and on /property/:id/virtual-tour (the page script calls `applyTourFrame`).
 *
 * A 360 Tours embed (https://tours.360ghar.com/embed/{tourId}) gets the same allow, sandbox and referrer policy as
 * the official embed code (360-tours/web/src/utils/embedCode.ts). Tours on other hosts (for example Kuula) get the
 * same allow and referrer policy, and the sandbox OTHER_TOUR_SANDBOX. A URL on the origin of this site gets
 * SITE_ORIGIN_TOUR_SANDBOX, which has no allow-same-origin. Owners can set any https URL, so no tour frame is without a
 * sandbox, and no sandbox lets the frame navigate this page.
 *
 * Pure functions only: no DOM globals, so server code, islands and page scripts can all import this file.
 */

export const TOURS_ORIGIN = 'https://tours.360ghar.com';

/** Same literal as EMBED_IFRAME_ALLOW in 360-tours/web/src/utils/embedCode.ts. */
export const TOUR_FRAME_ALLOW = 'fullscreen; xr-spatial-tracking; accelerometer; gyroscope';

/** Same literal as EMBED_IFRAME_SANDBOX. Applied to tours.360ghar.com embeds. */
export const TOURS_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms';

/**
 * The sandbox for a tour on any other host. The owner of a listing sets `virtual_tour_url`, so the frame can hold any
 * https page. There is no allow-top-navigation token, so the frame cannot send this page to another site. There is no
 * allow-popups-to-escape-sandbox token, so a window that the frame opens keeps the sandbox and cannot do that either.
 * allow-orientation-lock and allow-pointer-lock let a 360 viewer lock the screen orientation (VR mode) and the pointer
 * (mouse look). Neither token lets the frame navigate this page.
 */
export const OTHER_TOUR_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-forms allow-orientation-lock allow-pointer-lock';

/** The origins that serve this site. A frame on one of them has the same origin as the page. */
export const SITE_ORIGINS: readonly string[] = ['https://360ghar.com', 'https://www.360ghar.com'];

/**
 * The sandbox for a tour URL on the origin of this site: OTHER_TOUR_SANDBOX less allow-same-origin. A frame with
 * allow-scripts, allow-same-origin and the origin of the page can remove its own sandbox through the parent document.
 * Without allow-same-origin the frame gets an opaque origin and cannot reach this page. Other hosts keep
 * allow-same-origin, because 360 viewers (Kuula) need their own origin for their storage and requests.
 *
 * This check sees only the URL string. A URL on another host can redirect the frame, or its script can navigate the
 * frame, to a page on this site. The pages of this site send X-Frame-Options: DENY and frame-ancestors 'none'
 * (src/lib/securityHeaders.ts, plan D27), so the browser does not load them in the frame. Only the static
 * /blueprint3d/ folder can load in a frame of this site.
 */
export const SITE_ORIGIN_TOUR_SANDBOX = 'allow-scripts allow-popups allow-forms allow-orientation-lock allow-pointer-lock';

/** Same literal as EMBED_IFRAME_REFERRER_POLICY. */
export const TOUR_FRAME_REFERRER_POLICY = 'strict-origin-when-cross-origin';

/** A 360 Tours tour id. */
const TOUR_ID = /^[A-Za-z0-9_-]{1,64}$/;
const EMBED_PATH = /^\/embed\/([A-Za-z0-9_-]{1,64})\/?$/;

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

/** https://tours.360ghar.com/embed/{tourId} when the id matches /^[A-Za-z0-9_-]{1,64}$/, else null. */
export function toursEmbedUrl(tourId: string | null | undefined): string | null {
  return tourId && TOUR_ID.test(tourId) ? `${TOURS_ORIGIN}/embed/${tourId}` : null;
}

/** The listing fields that tell the site that a listing has a tour. */
export type TourFields = { virtual_tour_url?: string | null; tour_id?: string | null };

/**
 * The tour URL that the site shows for a listing, or null for "no tour". The property pages and the "Create 360 tour"
 * links use this one rule. A safe `virtual_tour_url` (safeTourUrl) comes first. Else the tours embed of `tour_id`:
 * the backend sets `tour_id` for a linked, public, published tour (attach_tour_links on GET /properties/me, the list
 * routes and the detail route), also when `virtual_tour_url` is empty.
 */
export function listingTourUrl(p: TourFields): string | null {
  return safeTourUrl(p.virtual_tour_url) ?? toursEmbedUrl(p.tour_id);
}

/** A copy of p with virtual_tour_url set to listingTourUrl(p) (same object when nothing changes). */
export function withSafeTour<T extends TourFields>(p: T): T {
  const raw = p.virtual_tour_url;
  const url = listingTourUrl(p);
  if (url === raw || (url === null && raw === undefined)) return p;
  return { ...p, virtual_tour_url: url };
}

/**
 * The tour id of https://tours.360ghar.com/embed/{tourId}: exact origin (no other host, subdomain or port), one path
 * segment, optional trailing slash, any query or hash; the id matches /^[A-Za-z0-9_-]{1,64}$/. Else null.
 */
export function toursTourId(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = parse(url);
  if (!u || u.origin !== TOURS_ORIGIN) return null;
  return EMBED_PATH.exec(u.pathname)?.[1] ?? null;
}

export type TourFrameAttrs = {
  src: string;
  allow: string;
  referrerPolicy: typeof TOUR_FRAME_REFERRER_POLICY;
  sandbox: string;
};

/** TOURS_EMBED_SANDBOX for a tours embed URL, SITE_ORIGIN_TOUR_SANDBOX for a URL on SITE_ORIGINS, else OTHER_TOUR_SANDBOX. */
function tourSandbox(url: string): string {
  if (toursTourId(url) !== null) return TOURS_EMBED_SANDBOX;
  const origin = parse(url)?.origin;
  return origin !== undefined && SITE_ORIGINS.includes(origin) ? SITE_ORIGIN_TOUR_SANDBOX : OTHER_TOUR_SANDBOX;
}

/**
 * The iframe attributes for a tour URL. sandbox is TOURS_EMBED_SANDBOX for a tours embed URL, SITE_ORIGIN_TOUR_SANDBOX
 * for a URL on the origin of this site, else OTHER_TOUR_SANDBOX.
 */
export function tourFrameAttrs(url: string): TourFrameAttrs {
  return {
    src: url,
    allow: TOUR_FRAME_ALLOW,
    referrerPolicy: TOUR_FRAME_REFERRER_POLICY,
    sandbox: tourSandbox(url),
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
 * Writes tourFrameAttrs(url) to el: the sandbox, allow, referrerPolicy, title and allowFullscreen = true, then src
 * last. Makes exactly one setAttribute call, setAttribute('sandbox', attrs.sandbox). Call it before the frame goes into
 * the document, so that the first load of the frame already has the sandbox and the permissions. It does not throw
 * for '' or a URL that does not parse.
 */
export function applyTourFrame(el: TourFrameTarget, url: string, title: string): void {
  const attrs = tourFrameAttrs(url);
  el.setAttribute('sandbox', attrs.sandbox);
  el.allow = attrs.allow;
  el.referrerPolicy = attrs.referrerPolicy;
  el.title = title;
  el.allowFullscreen = true;
  el.src = attrs.src;
}

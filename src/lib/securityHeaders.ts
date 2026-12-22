/**
 * Security headers every response carried on Netlify (the /* rule in netlify.toml). Workers _headers applies only
 * to static files, so Worker (SSR) responses set them in src/middleware.ts; static files (prerendered pages too) get
 * the same values from public/_headers.
 *
 * Change this object, the /* block of public/_headers and the /* block of netlify.toml together. No page of the site
 * can load in a frame, also not in a frame of this site (plan D27): a tour frame keeps allow-same-origin when it
 * redirects to a page of this site. The Content-Security-Policy has only frame-ancestors, so it does not limit what
 * the page loads or frames. The Permissions-Policy does not name the features that the tour frame asks for, so the
 * iframe allow attribute can pass them to https://tours.360ghar.com. securityHeaders.test.ts checks both rules.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
};

/**
 * The one exception: the design blueprint tool (src/features/tools/blueprint) frames /blueprint3d/index.html, a static
 * page. The /blueprint3d/* block of public/_headers removes the two frame headers of /* and sets these, so only this
 * origin can frame that folder.
 */
export const SAME_ORIGIN_FRAME_PATH = '/blueprint3d/*';
export const SAME_ORIGIN_FRAME_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
};

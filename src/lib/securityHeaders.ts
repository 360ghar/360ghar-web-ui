/**
 * Security headers every response carried on Netlify (the /* rule in netlify.toml). Workers _headers applies only
 * to static files, so Worker (SSR) responses set them in src/middleware.ts; static files get the same values from
 * public/_headers.
 *
 * Change this object, the /* block of public/_headers and the /* block of netlify.toml together. There is no
 * Content-Security-Policy. The Permissions-Policy does not name the features that the tour frame asks for, so the
 * iframe allow attribute can pass them to https://tours.360ghar.com. securityHeaders.test.ts checks both rules.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
};

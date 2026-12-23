import { handle } from '@astrojs/cloudflare/handler';
import { env } from 'cloudflare:workers';
import { places } from 'virtual:locality-pilot';
import { SECURITY_HEADERS } from './lib/securityHeaders';

// Keep Astro's standard handler for all other routes and all dev/build requests.
export default {
  async fetch(...args: Parameters<typeof handle>) {
    const [request] = args;
    const { pathname } = new URL(request.url);
    // Only the internal ASSETS binding may read generated layouts. External
    // callers must use canonical routes, which verify the live search first.
    if (pathname.startsWith('/layout-data/')) {
      return new Response(null, {
        status: 404,
        headers: { ...SECURITY_HEADERS, 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
      });
    }
    if (import.meta.env.PROD && env.LOCALITY_HTML_PILOT === '1' && request.method === 'GET'
        && !request.url.includes('?') && !request.headers.has('authorization') && !request.headers.has('cookie')) {
      const match = /^\/(hi\/)?locality\/([a-z0-9-]+)\/(buy|rent)$/.exec(pathname);
      if (match && Object.hasOwn(places, match[2]!)) {
        const { pilotOrRender } = await import('./features/localities/pilot');
        return pilotOrRender(request, match[2]!, match[3] === 'buy' ? 'buy' : 'rent', match[1] ? 'hi' : 'en', () => handle(...args));
      }
    }
    return handle(...args);
  },
};

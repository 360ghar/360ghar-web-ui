import { handle } from '@astrojs/cloudflare/handler';
import { env } from 'cloudflare:workers';
import { places } from 'virtual:locality-pilot';

// Keep Astro's standard handler for all other routes and all dev/build requests.
export default {
  async fetch(...args: Parameters<typeof handle>) {
    const [request] = args;
    if (import.meta.env.PROD && env.LOCALITY_HTML_PILOT === '1' && request.method === 'GET'
        && !request.url.includes('?') && !request.headers.has('authorization') && !request.headers.has('cookie')) {
      const match = /^\/(hi\/)?locality\/([a-z0-9-]+)\/(buy|rent)$/.exec(new URL(request.url).pathname);
      if (match && Object.hasOwn(places, match[2]!)) {
        const { pilotOrRender } = await import('./features/localities/pilot');
        return pilotOrRender(request, match[2]!, match[3] === 'buy' ? 'buy' : 'rent', match[1] ? 'hi' : 'en', () => handle(...args));
      }
    }
    return handle(...args);
  },
};

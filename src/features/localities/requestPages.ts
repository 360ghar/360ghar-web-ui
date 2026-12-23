import type { FirstPage } from '@/features/search/load';

// If a pilot URL needs SSR, pass the just-read page through to the Astro
// handler. Only the very same Request can see it. No URL cache or TTL.
export const requestPages = new WeakMap<Request, FirstPage>();

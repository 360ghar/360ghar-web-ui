/**
 * The site-wide JSON-LD blocks as a page emits them, for fixtures.test.ts and scripts/validate-structured-data.mjs.
 * Relative imports with extensions only: Node's type stripping loads this file.
 */
import { siteBlocks, speakableWebPage } from './siteSchemas.ts';

const ctx = (b: object) => ({ '@context': 'https://schema.org', ...b });

/** Named blocks as a page would emit them (with @context). */
export function fixtureBlocks(): Record<string, object[]> {
  return {
    'site-wide (every page)': siteBlocks().map(ctx),
    'speakable page': [ctx(speakableWebPage('https://360ghar.com/faq', ['#main h1'])!)],
  };
}

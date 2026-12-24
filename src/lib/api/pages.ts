import type { ItemOf, PageShape } from './types';

/**
 * Every row of a cursor list: follows `next_cursor` while `has_more`. Use it when
 * a screen needs all rows (a favourites set, a dropdown, a sitemap). One page is
 * at most 100 rows, so a list that is read once must not stop at page 1.
 * A list that cannot be read to its end throws: a part of it must not pass for all of it.
 * ponytail: capped at `maxPages` pages of 100 rows (the largest list, the project register, holds about
 * 14,000); move to a backend export when a list outgrows it.
 */
export async function collectPages<P extends PageShape>(fetchPage: (cursor: string | null) => Promise<P>, maxPages = 200): Promise<ItemOf<P>[]> {
  const out: ItemOf<P>[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i += 1) {
    const page: P = await fetchPage(cursor);
    out.push(...(page.items as ItemOf<P>[]));
    if (!page.has_more || !page.next_cursor) return out;
    cursor = page.next_cursor;
    if (seen.has(cursor)) throw new Error('The list sent the same cursor twice.');
    seen.add(cursor);
  }
  throw new Error(`The list has more than ${maxPages} pages.`);
}

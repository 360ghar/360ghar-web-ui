/** Property tests for booking days and tour frames. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isDate, isoDay } from '@/lib/dates';
import { SLOTS, slotOpen } from './slots';
import { SITE_ORIGINS, listingTourUrl, tourFrameAttrs, tourOpenUrl } from './tourFrame';
import { VISIT_WINDOW_DAYS, visitDayFromParam } from './visitDay';

const now = fc.date({ min: new Date('2024-01-01T00:00:00Z'), max: new Date('2035-01-01T00:00:00Z'), noInvalidDate: true });

describe('visit times', () => {
  it('that are open are always in the future, and an open day keeps its later times open', () => {
    return fc.assert(
      fc.property(now, fc.integer({ min: -3, max: 10 }), (at, ahead) => {
        const day = isoDay(new Date(at.getFullYear(), at.getMonth(), at.getDate() + ahead));
        const open = SLOTS.map((s) => slotOpen(day, s, at));
        SLOTS.forEach((s, i) => open[i] && expect(new Date(`${day}T${s}`).getTime()).toBeGreaterThan(at.getTime()));
        // Once a time is open, every later one is.
        expect(open).toEqual([...open].sort((a, b) => Number(a) - Number(b)));
        if (ahead > 0) expect(open.every(Boolean)).toBe(true);
        if (ahead < 0) expect(open.some(Boolean)).toBe(false);
      }),
    );
  });

  it('a day from the address is used only when the form offers it with a time still open', () => {
    return fc.assert(
      fc.property(now, fc.integer({ min: -20, max: 20 }), fc.string(), (at, ahead, junk) => {
        const day = isoDay(new Date(at.getFullYear(), at.getMonth(), at.getDate() + ahead));
        const offered = ahead >= 0 && ahead < VISIT_WINDOW_DAYS && SLOTS.some((s) => slotOpen(day, s, at));
        expect(visitDayFromParam(day, at)).toBe(offered ? day : null);
        if (!isDate(junk)) expect(visitDayFromParam(junk, at)).toBeNull();
      }),
    );
  });
});

describe('tour frames', () => {
  const link = fc.oneof(
    fc.webUrl({ withQueryParameters: true, withFragments: true }),
    fc.string(),
    fc
      .tuple(
        fc.constantFrom('https://', 'http://', 'HTTPS://', 'javascript:', 'data:text/html,', '//', ' https://', 'https:\\\\', 'https://user@'),
        fc.constantFrom('360ghar.com', 'www.360ghar.com', 'WWW.360Ghar.com', '360ghar.com:443', '360ghar.com.', 'tours.360ghar.com', 'tours.360ghar.com.evil.io', 'kuula.co', '360ghar.com%2eevil.io'),
        fc.constantFrom('', '/', '/embed/abc', '/embed/abc/', '/embed/../property/1', '/embed/a b', '/view/x?y#z'),
      )
      .map((p) => p.join('')),
  );

  it('show https pages only, always in a sandbox that cannot move the page or reach this site', () => {
    return fc.assert(
      fc.property(link, fc.option(fc.oneof(fc.string(), fc.stringMatching(/^[\w-]{1,70}$/))), (raw, id) => {
        const url = listingTourUrl({ virtual_tour_url: raw, tour_id: id });
        if (url === null) return;
        const target = new URL(url);
        expect(target.protocol).toBe('https:');
        const { src, sandbox } = tourFrameAttrs(url);
        expect(src).toBe(url);
        expect(sandbox).toContain('allow-scripts');
        expect(sandbox).not.toMatch(/allow-top-navigation|allow-modals|allow-popups-to-escape/);
        // A frame of this site with scripts and its own origin could remove its sandbox.
        if (SITE_ORIGINS.includes(target.origin)) expect(sandbox).not.toContain('allow-same-origin');
        expect(new URL(tourOpenUrl(url)).origin).toBe(target.origin);
      }),
      { numRuns: 1000 },
    );
  });
});

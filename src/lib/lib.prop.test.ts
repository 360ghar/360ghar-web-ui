/** Property tests for the small shared rules in src/lib: each one covers a family of bugs this site has had. */
import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import localityRedirects from '@/data/locality-redirects.json';
import { ANALYTICS_MAX_WAIT_MS, ANALYTICS_QUIET_MS, scheduleAnalyticsStart } from './analytics/scheduler';
import { captureLanding, clearSessionTouch, landing, recordSession } from './customerTouch';
import { daysBetween, isDate, isoDay } from './dates';
import { escapeHtml, escapeXml } from './escape';
import { localeFromPath, localizePath, stripLocale } from './i18n/locale';
import { normalizeMobile, tenDigits, toE164 } from './phone';
import { EXACT, TYPE_ALIASES, legacyRedirect } from './redirects';
import { proxyWellKnown } from './well-known';

/** Any text, with lone surrogate halves and control characters. */
const anyText = fc.string({ unit: 'binary' });
const badText = fc.array(fc.oneof(fc.integer({ min: 0, max: 0xffff }).map((n) => String.fromCharCode(n)), fc.constantFrom('&', '<', '"', "'", '😀', 'क', '\ud83d')), { maxLength: 40 }).map((a) => a.join(''));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('phone numbers', () => {
  const mobile = fc.tuple(fc.constantFrom('6', '7', '8', '9'), fc.stringMatching(/^\d{9}$/)).map(([a, b]) => a + b);
  const writing = fc.constantFrom(
    (d: string) => d,
    (d: string) => `+91${d}`,
    (d: string) => `91 ${d}`,
    (d: string) => `0${d}`,
    (d: string) => `+91-${d.slice(0, 5)} ${d.slice(5)}`,
    (d: string) => `(+91) ${d.slice(0, 3)}-${d.slice(3)}`,
  );

  it('reads every writing of a mobile number as the same 10 digits', () => {
    return fc.assert(
      fc.property(mobile, writing, (d, write) => {
        expect(normalizeMobile(write(d))).toBe(d);
        expect(normalizeMobile(toE164(d))).toBe(d);
      }),
    );
  });

  it('answers 10 digits or nothing for any text, and reads its own answer unchanged', () => {
    return fc.assert(
      fc.property(fc.oneof(anyText, fc.stringMatching(/^[+\d ()-]{0,16}$/)), (raw) => {
        const d = tenDigits(raw);
        if (d !== null) expect(d).toMatch(/^\d{10}$/);
        expect(tenDigits(d)).toBe(d);
        expect(normalizeMobile(raw)).toMatch(/^([6-9]\d{9})?$/);
      }),
    );
  });
});

describe('calendar dates', () => {
  it('isDate knows every day from 1900 to 2100 and no other', () => {
    let wrong = 0;
    const pad = (n: number) => String(n).padStart(2, '0');
    for (let y = 1900; y <= 2100; y++) {
      const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      for (let m = 0; m <= 99; m++) for (let d = 0; d <= 99; d++) if (isDate(`${y}-${pad(m)}-${pad(d)}`) !== (d >= 1 && d <= (days[m - 1] ?? 0))) wrong += 1;
    }
    expect(wrong).toBe(0);
  });

  it('daysBetween counts calendar days, whatever the clock changes in between', () => {
    return fc.assert(
      fc.property(fc.integer({ min: 1950, max: 2090 }), fc.integer({ min: 0, max: 11 }), fc.integer({ min: 1, max: 28 }), fc.integer({ min: -4000, max: 4000 }), (y, m, d, n) => {
        const from = isoDay(new Date(y, m, d, 12));
        const to = isoDay(new Date(y, m, d + n, 12));
        expect(daysBetween(from, to)).toBe(n);
        expect(daysBetween(to, from) + n).toBe(0);
      }),
    );
  });
});

describe('escaping', () => {
  it('escapeXml keeps only characters XML allows, and leaves no markup', () => {
    return fc.assert(
      fc.property(badText, (s) => {
        const out = escapeXml(s);
        for (const ch of out) {
          const c = ch.codePointAt(0)!;
          expect(c === 9 || c === 10 || c === 13 || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd) || c >= 0x10000).toBe(true);
        }
        expect(out.replace(/&(amp|lt|gt|quot|apos);/g, '')).not.toMatch(/[&<>"']/);
      }),
    );
  });

  it('escapeHtml leaves no markup and loses no text', () => {
    const back: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };
    return fc.assert(
      fc.property(badText, (s) => {
        const out = escapeHtml(s);
        expect(out).not.toMatch(/[<>"]/);
        expect(out.replace(/&(?:amp|lt|gt|quot);/g, (e) => back[e]!)).toBe(s);
      }),
    );
  });
});

describe('locale paths', () => {
  it('adds and removes /hi without losing the rest of the path', () => {
    const path = fc.array(fc.stringMatching(/^[a-z0-9-]{1,8}$/).filter((s) => s !== 'hi'), { maxLength: 3 }).map((p) => `/${p.join('/')}`);
    const near = fc.constantFrom('/hisar', '/hi-tech/x', '/hills', '/a/hi');
    return fc.assert(
      fc.property(fc.oneof(path, near), fc.constantFrom('', '?q=/hi/a', '#x'), (p, tail) => {
        expect(localeFromPath(p)).toBe('en');
        const hi = localizePath(p + tail, 'hi');
        expect(localeFromPath(hi.split(/[?#]/)[0]!)).toBe('hi');
        expect(localizePath(hi, 'hi')).toBe(hi);
        expect(localizePath(hi, 'en')).toBe(p + tail);
        expect(stripLocale(localizePath(p, 'hi'))).toBe(p);
      }),
    );
  });
});

describe('old addresses', () => {
  const words = ['property', 'projects', 'truth', 'home-two', 'gurugram', 'gurgaon', 'locality', 'delhi', 'buy', 'rent', 'pg', 'lease', 'flats', 'budget', 'amenity', 'Sector-57', '%E0%A4%95', 'constructor', '__proto__', 'favicon.png', 'img', ...Object.keys(TYPE_ALIASES)];
  const path = fc.tuple(fc.constantFrom('', '/hi'), fc.array(fc.constantFrom(...words), { maxLength: 4 }), fc.constantFrom('', '/')).map(([l, p, end]) => `${l}/${p.join('/')}${end}`);

  it('reach their new address in one 301, never in a loop or a chain', () => {
    return fc.assert(
      fc.property(path, (from) => {
        const to = legacyRedirect(from);
        if (to === null) return;
        expect(to).not.toBe(from);
        expect(to).toMatch(/^\/(?!\/)/);
        expect(legacyRedirect(to)).toBeNull();
      }),
      { numRuns: 2000 },
    );
  });

  it('send every old page address and every city and type word to its new page in one hop, in both languages', () => {
    const old = Object.keys(EXACT);
    for (const type of Object.keys(TYPE_ALIASES)) for (const city of ['gurugram', 'gurgaon']) for (const intent of ['buy', 'rent', 'pg']) for (const facet of ['', '/2-bhk']) old.push(`/${city}/${intent}/${type}${facet}`);
    const wrong = old
      .flatMap((path) => [path, `${path}/`, `/hi${path}`, `/hi${path}/`])
      .filter((from) => {
        const to = legacyRedirect(from);
        return to === null || legacyRedirect(to) !== null;
      });
    expect(wrong).toEqual([]);
  });

  it('send every scraped locality to its real page in one hop, in both languages', () => {
    const chains: string[] = [];
    for (const slug of Object.keys(localityRedirects))
      for (const pre of ['', '/hi'])
        for (const tail of ['', '/buy', '/rent', '/pg', '/lease']) {
          const to = legacyRedirect(`${pre}/locality/${slug}${tail}`);
          if (!to?.startsWith(`${pre}/locality/`) || legacyRedirect(to) !== null || !/\/locality\/[^/]+(\/(buy|rent))?$/.test(to)) chains.push(`${slug}${tail}`);
        }
    expect(chains).toEqual([]);
  });
});

describe('campaign labels', () => {
  const value = fc.oneof(anyText, fc.stringMatching(/^[A-Za-z0-9_-]{1,70}$/), fc.stringMatching(/^[A-Za-z][A-Za-z_-]{60,70}$/), fc.constantFrom('diwali-2026-12-24', 'summer-2026-02-30', 'chatgpt.com', 'call-9810467231', 'a@b.co', 'https://x.y/?t=1'));
  const url = fc
    .tuple(fc.webPath(), fc.dictionary(fc.constantFrom('utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'q', 'access_token', 'gclid'), value))
    .map(([path, q]) => new URL(`${path || '/'}?${new URLSearchParams(q)}`.replace(/^\/+/, '/'), 'https://360ghar.com'));

  it('are slugs of at most 64 characters with fewer than 7 digits, or a campaign that ends in a real day', () => {
    const ours = new Set(['Google Ads', 'google.com', 'google.co.in', 'bing.com', 'instagram.com', 'facebook.com', 'whatsapp.com', 't.co']);
    return fc.assert(
      fc.property(url, fc.oneof(fc.constant(''), fc.webUrl()), (u, referrer) => {
        const tags = landing(u, referrer);
        for (const [field, label] of Object.entries(tags)) {
          expect(['source', 'medium', 'campaign', 'content', 'referral', 'landing']).toContain(field);
          if (field === 'source' && ours.has(label)) continue;
          expect(label).toMatch(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/);
          if (label.replace(/\D/g, '').length >= 7) {
            expect(field).toBe('campaign');
            expect(isDate(label.slice(-10))).toBe(true);
          }
        }
      }),
      { numRuns: 500 },
    );
  });
});

describe('the campaign report', () => {
  const step = fc.oneof(
    fc.record({ do: fc.constant('land' as const), campaign: fc.constantFrom('', 'winter', 'monsoon') }),
    fc.record({ do: fc.constant('report' as const), account: fc.constantFrom('a', 'b'), answer: fc.constantFrom('taken', 'taken', 'refused', 'offline') }),
    fc.record({ do: fc.constant('wait' as const), minutes: fc.constantFrom(1, 14, 31) }),
    fc.record({ do: fc.constant('sign out' as const) }),
  );
  const MINUTES = 60_000;

  it('reaches the server once per account and campaign, again after a failure, and never after 30 minutes', () =>
    fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 25 }), async (steps) => {
        vi.useFakeTimers({ now: 1_800_000_000_000 });
        const saved = new Map<string, string>();
        vi.stubEnv('PROD', true);
        vi.stubGlobal('window', {});
        vi.stubGlobal('navigator', {});
        vi.stubGlobal('document', { referrer: '' });
        vi.stubGlobal('performance', { getEntriesByType: () => [] });
        vi.stubGlobal('sessionStorage', {
          getItem: (key: string) => saved.get(key) ?? null,
          setItem: (key: string, value: string) => saved.set(key, value),
          removeItem: (key: string) => saved.delete(key),
        });
        clearSessionTouch();
        // What the page should know: the campaign still to report, and what the server took last.
        let waiting: { campaign: string; until: number } | null = null;
        let taken: { account: string; campaign: string; until: number } | null = null;
        for (const s of steps) {
          const now = Date.now();
          if (waiting && waiting.until <= now) waiting = null;
          if (taken && taken.until <= now) taken = null;
          if (s.do === 'land') {
            vi.stubGlobal('location', { href: `https://360ghar.com/${s.campaign && `?utm_campaign=${s.campaign}`}`, origin: 'https://360ghar.com' });
            captureLanding();
            if (s.campaign) waiting = { campaign: s.campaign, until: now + 30 * MINUTES };
          } else if (s.do === 'report') {
            const sent: (string | undefined)[] = [];
            await recordSession(s.account, async (tags) => {
              sent.push(tags.campaign);
              if (s.answer === 'offline') throw new Error('offline');
              return { response: new Response(null, { status: s.answer === 'taken' ? 204 : 500 }) };
            });
            const known = taken?.account === s.account && (!waiting || waiting.campaign === taken.campaign);
            expect(sent).toEqual(known ? [] : [waiting?.campaign]);
            if (!known && s.answer === 'taken') taken = { account: s.account, campaign: waiting?.campaign ?? '', until: now + 30 * MINUTES };
            if (known || s.answer === 'taken') waiting = null;
          } else if (s.do === 'wait') await vi.advanceTimersByTimeAsync(s.minutes * MINUTES);
          else {
            clearSessionTouch();
            waiting = taken = null;
            expect(saved.size).toBe(0);
          }
        }
        // With no more visits, nothing stays in the tab.
        await vi.advanceTimersByTimeAsync(31 * MINUTES);
        expect(saved.size).toBe(0);
      }),
      { numRuns: 200 },
    ));
});

describe('app link files', () => {
  it('lets a cache keep a good answer only, for every status', async () => {
    const wrong: number[] = [];
    for (let status = 200; status < 600; status++) {
      vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status })));
      const headers = (await proxyWellKnown('assetlinks.json')).headers;
      const kept = headers.get('Cache-Control') !== 'no-store' || headers.has('Cloudflare-CDN-Cache-Control');
      if (kept !== (status < 300)) wrong.push(status);
    }
    expect(wrong).toEqual([]);
  });
});

describe('the start of analytics', () => {
  /** Replays paint candidates and interactions on a fake page. Returns the time analytics began, once. */
  function run(paints: number[], touch: number | null) {
    vi.useFakeTimers({ now: 0 });
    const on: Record<string, () => void> = {};
    let paint = () => {};
    class Observer {
      static supportedEntryTypes = ['largest-contentful-paint'];
      constructor(cb: (l: { getEntries: () => unknown[] }) => void) {
        paint = () => cb({ getEntries: () => [{}] });
      }
      observe() {}
      disconnect() {
        paint = () => {};
      }
    }
    vi.stubGlobal('PerformanceObserver', Observer);
    vi.stubGlobal('document', { readyState: 'complete' });
    vi.stubGlobal('window', {
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (id: number) => clearTimeout(id),
      requestIdleCallback: (f: () => void) => f(),
      addEventListener: (e: string, f: () => void) => (on[e] = f),
      removeEventListener: (e: string) => delete on[e],
    });
    const began: number[] = [];
    scheduleAnalyticsStart(() => began.push(Date.now()));
    for (const at of paints) setTimeout(() => paint(), at);
    if (touch !== null) setTimeout(() => on.scroll?.(), touch);
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
    return began;
  }

  it('happens once: at a touch, or when the page stopped painting, and never after the cap', () => {
    return fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 12_000 }), { maxLength: 6 }), fc.option(fc.integer({ min: 1, max: 15_000 })), (paints, touch) => {
        const began = run(paints, touch);
        expect(began).toHaveLength(1);
        const at = began[0]!;
        expect(at).toBeLessThanOrEqual(ANALYTICS_MAX_WAIT_MS);
        if (at === touch || at === ANALYTICS_MAX_WAIT_MS) return;
        expect(paints.filter((p) => p > at - ANALYTICS_QUIET_MS && p < at)).toEqual([]);
        expect(paints).toContain(at - ANALYTICS_QUIET_MS);
      }),
      { numRuns: 300 },
    );
  });
});

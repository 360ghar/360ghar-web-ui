import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Property, PropertyDetail } from '@/lib/api/types';
import { TourFrame } from './TourEmbed';
import {
  OTHER_TOUR_SANDBOX,
  SITE_ORIGINS,
  SITE_ORIGIN_TOUR_SANDBOX,
  TOUR_FRAME_ALLOW,
  TOUR_FRAME_REFERRER_POLICY,
  TOURS_EMBED_SANDBOX,
  TOURS_ORIGIN,
  applyTourFrame,
  listingTourUrl,
  safeTourUrl,
  toursEmbedUrl,
  toursTourId,
  tourFrameAttrs,
  tourOpenUrl,
  withSafeTour,
  type TourFrameTarget,
} from './tourFrame';

const UUID = '3f2b8c1e-9a4d-4e6f-8b2a-1c5d7e9f0a3b';
const TOURS_EMBED = `${TOURS_ORIGIN}/embed/${UUID}`;
const KUULA = 'https://kuula.co/share/collection/7abcd?logo=1&info=0';

// Compile-time check: the browser iframe fits the target type, so the page script can pass it in.
const iframeFits: HTMLIFrameElement extends TourFrameTarget ? true : false = true;

describe('tour frame contract literals', () => {
  it('match the tours embed code', () => {
    expect(TOURS_ORIGIN).toBe('https://tours.360ghar.com');
    expect(TOUR_FRAME_ALLOW).toBe('fullscreen; xr-spatial-tracking; accelerometer; gyroscope');
    expect(TOURS_EMBED_SANDBOX).toBe('allow-scripts allow-same-origin allow-popups allow-forms');
    expect(TOUR_FRAME_REFERRER_POLICY).toBe('strict-origin-when-cross-origin');
    expect(iframeFits).toBe(true);
  });

  it('give other hosts the tours tokens plus orientation and pointer lock', () => {
    expect(OTHER_TOUR_SANDBOX).toBe('allow-scripts allow-same-origin allow-popups allow-forms allow-orientation-lock allow-pointer-lock');
    expect(OTHER_TOUR_SANDBOX.startsWith(`${TOURS_EMBED_SANDBOX} `)).toBe(true);
  });

  it('give a URL on the origin of this site the other-host tokens without allow-same-origin', () => {
    expect(SITE_ORIGINS).toEqual(['https://360ghar.com', 'https://www.360ghar.com']);
    expect(SITE_ORIGIN_TOUR_SANDBOX).toBe('allow-scripts allow-popups allow-forms allow-orientation-lock allow-pointer-lock');
    expect(SITE_ORIGIN_TOUR_SANDBOX.split(' ')).not.toContain('allow-same-origin');
    expect(SITE_ORIGIN_TOUR_SANDBOX).toBe(OTHER_TOUR_SANDBOX.replace('allow-same-origin ', ''));
  });

  it.each([
    ['TOURS_EMBED_SANDBOX', TOURS_EMBED_SANDBOX],
    ['OTHER_TOUR_SANDBOX', OTHER_TOUR_SANDBOX],
    ['SITE_ORIGIN_TOUR_SANDBOX', SITE_ORIGIN_TOUR_SANDBOX],
  ])('%s does not let the frame or its popups navigate this page', (_name, sandbox) => {
    const tokens = sandbox.split(' ');
    expect(tokens.filter((t) => t.startsWith('allow-top-navigation'))).toEqual([]);
    expect(tokens).not.toContain('allow-popups-to-escape-sandbox');
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});

describe('safeTourUrl', () => {
  it('keeps a trimmed https URL', () => {
    expect(safeTourUrl(TOURS_EMBED)).toBe(TOURS_EMBED);
    expect(safeTourUrl(`  ${KUULA}\n`)).toBe(KUULA);
    expect(safeTourUrl('HTTPS://kuula.co/share/x')).toBe('HTTPS://kuula.co/share/x');
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['not a URL', 'not a url'],
    ['relative path', '/embed/abc'],
    ['http', 'http://tours.360ghar.com/embed/abc'],
    ['javascript', 'javascript:alert(1)'],
    ['javascript with spaces', '  JavaScript:alert(document.cookie)'],
    ['data', 'data:text/html,<script>alert(1)</script>'],
    ['protocol-relative', '//tours.360ghar.com/embed/abc'],
  ])('drops %s', (_name, raw) => {
    expect(safeTourUrl(raw)).toBeNull();
  });
});

describe('withSafeTour', () => {
  it('returns the same object when nothing changes', () => {
    const https = { id: 1, virtual_tour_url: TOURS_EMBED };
    const none = { id: 2, virtual_tour_url: null };
    const absent: { id: number; virtual_tour_url?: string | null } = { id: 3 };
    expect(withSafeTour(https)).toBe(https);
    expect(withSafeTour(none)).toBe(none);
    expect(withSafeTour(absent)).toBe(absent);
    expect('virtual_tour_url' in withSafeTour(absent)).toBe(false);
  });

  it('returns a copy with null for an unsafe URL and leaves the input as it was', () => {
    const p = { id: 4, title: 'Flat', virtual_tour_url: 'javascript:alert(1)' };
    const out = withSafeTour(p);
    expect(out).not.toBe(p);
    expect(out).toEqual({ id: 4, title: 'Flat', virtual_tour_url: null });
    expect(p.virtual_tour_url).toBe('javascript:alert(1)');
  });

  it('returns a copy with the trimmed URL', () => {
    const p = { id: 5, virtual_tour_url: `  ${TOURS_EMBED} ` };
    expect(withSafeTour(p)).toEqual({ id: 5, virtual_tour_url: TOURS_EMBED });
  });

  it('turns an empty string into null', () => {
    expect(withSafeTour({ virtual_tour_url: '' })).toEqual({ virtual_tour_url: null });
  });

  it('fills an empty or unsafe URL with the tours embed of tour_id', () => {
    expect(withSafeTour({ id: 7, virtual_tour_url: null, tour_id: UUID })).toEqual({ id: 7, virtual_tour_url: TOURS_EMBED, tour_id: UUID });
    expect(withSafeTour({ id: 7, tour_id: UUID })).toEqual({ id: 7, virtual_tour_url: TOURS_EMBED, tour_id: UUID });
    expect(withSafeTour({ virtual_tour_url: 'http://kuula.co/share/abc', tour_id: UUID }).virtual_tour_url).toBe(TOURS_EMBED);
  });

  it('keeps a safe URL and the same object when tour_id is also set', () => {
    const p = { id: 8, virtual_tour_url: KUULA, tour_id: UUID };
    expect(withSafeTour(p)).toBe(p);
  });

  it('ignores a tour_id that is not a tours id', () => {
    const p = { id: 9, virtual_tour_url: null, tour_id: '../x' };
    expect(withSafeTour(p)).toBe(p);
  });
});

describe('toursEmbedUrl', () => {
  it('builds the tours embed URL of a tour id', () => {
    expect(toursEmbedUrl(UUID)).toBe(TOURS_EMBED);
    expect(toursEmbedUrl('Ab_9-z')).toBe(`${TOURS_ORIGIN}/embed/Ab_9-z`);
    expect(toursTourId(toursEmbedUrl(UUID))).toBe(UUID);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['a slash', 'a/b'],
    ['a dot', 'a.b'],
    ['a space', ' abc'],
    ['a query', 'abc?x=1'],
    ['65 characters', 'a'.repeat(65)],
  ])('returns null for %s', (_name, id) => {
    expect(toursEmbedUrl(id)).toBeNull();
  });
});

describe('public tour fields on a listing', () => {
  type TourField = 'tour_id' | 'virtual_tour_url' | 'tour_cover_pano_url';
  type TourData = Pick<Property, TourField> & Pick<PropertyDetail, TourField>;

  it('never promotes a cover image to a tour when capture is in progress', () => {
    const p: TourData = { tour_id: null, virtual_tour_url: null, tour_cover_pano_url: 'https://images.example/old-cover.jpg' };
    expect(listingTourUrl(p)).toBeNull();
    expect(withSafeTour(p).virtual_tour_url).toBeNull();
  });

  it.each([
    [null, TOURS_EMBED, TOURS_EMBED_SANDBOX],
    [TOURS_EMBED, TOURS_EMBED, TOURS_EMBED_SANDBOX],
    [KUULA, KUULA, OTHER_TOUR_SANDBOX],
  ] as const)('uses the selected URL and sandbox when a linked property has URL %s', (url, target, sandbox) => {
    const detail: TourData = { virtual_tour_url: url, tour_id: UUID, tour_cover_pano_url: null };
    const gallery = withSafeTour(detail);
    expect(gallery.virtual_tour_url).toBe(target);
    const frame = renderToStaticMarkup(<TourFrame title="360° टूर" url={gallery.virtual_tour_url!} />);
    expect(frame).toContain(`src="${target.replaceAll('&', '&amp;')}"`);
    expect(frame).toContain(`sandbox="${sandbox}"`);
    expect(frame).toContain('title="360° टूर"');
  });
});

describe('listingTourUrl', () => {
  it.each([
    ['a safe URL', { virtual_tour_url: KUULA }, KUULA],
    ['a trimmed safe URL', { virtual_tour_url: ` ${KUULA} ` }, KUULA],
    ['a safe URL before tour_id', { virtual_tour_url: KUULA, tour_id: UUID }, KUULA],
    ['tour_id only', { tour_id: UUID }, TOURS_EMBED],
    ['tour_id with a null URL', { virtual_tour_url: null, tour_id: UUID }, TOURS_EMBED],
    ['tour_id with an http URL', { virtual_tour_url: 'http://kuula.co/share/abc', tour_id: UUID }, TOURS_EMBED],
    ['an http URL', { virtual_tour_url: 'http://kuula.co/share/abc' }, null],
    ['an http URL and a null tour_id', { virtual_tour_url: 'http://kuula.co/share/abc', tour_id: null }, null],
    ['a tour_id that is not a tours id', { virtual_tour_url: null, tour_id: 'a.b' }, null],
    ['nothing', {}, null],
  ])('%s', (_name, p, want) => {
    expect(listingTourUrl(p)).toBe(want);
  });
});

describe('toursTourId', () => {
  it.each([
    ['a UUID id', TOURS_EMBED, UUID],
    ['a trailing slash', `${TOURS_EMBED}/`, UUID],
    ['a query and a hash', `${TOURS_EMBED}?scene=2&autorotate=0#hall`, UUID],
    ['a short id', `${TOURS_ORIGIN}/embed/Ab_9-z`, 'Ab_9-z'],
    ['the default port', `https://tours.360ghar.com:443/embed/${UUID}`, UUID],
    ['an upper-case host', `https://TOURS.360ghar.com/embed/${UUID}`, UUID],
    ['an id of 64 characters', `${TOURS_ORIGIN}/embed/${'a'.repeat(64)}`, 'a'.repeat(64)],
  ])('reads the id with %s', (_name, url, id) => {
    expect(toursTourId(url)).toBe(id);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['not a URL', 'tours.360ghar.com/embed/abc'],
    ['http', `http://tours.360ghar.com/embed/${UUID}`],
    ['javascript', 'javascript:alert(1)'],
    ['a look-alike suffix host', `https://tours.360ghar.com.evil.test/embed/${UUID}`],
    ['a subdomain', `https://x.tours.360ghar.com/embed/${UUID}`],
    ['the parent host', `https://360ghar.com/embed/${UUID}`],
    ['a port', `https://tours.360ghar.com:8443/embed/${UUID}`],
    ['the view path', `${TOURS_ORIGIN}/view/${UUID}`],
    ['two segments', `${TOURS_ORIGIN}/embed/a/b`],
    ['no id', `${TOURS_ORIGIN}/embed/`],
    ['an id with a dot', `${TOURS_ORIGIN}/embed/a.b`],
    ['an encoded slash', `${TOURS_ORIGIN}/embed/a%2Fb`],
    ['an id of 65 characters', `${TOURS_ORIGIN}/embed/${'a'.repeat(65)}`],
    ['a prefix path', `${TOURS_ORIGIN}/x/embed/${UUID}`],
    ['Kuula', KUULA],
  ])('returns null for %s', (_name, url) => {
    expect(toursTourId(url)).toBeNull();
  });
});

describe('tourFrameAttrs', () => {
  it('sandboxes a tours embed', () => {
    expect(tourFrameAttrs(TOURS_EMBED)).toEqual({
      src: TOURS_EMBED,
      allow: TOUR_FRAME_ALLOW,
      referrerPolicy: TOUR_FRAME_REFERRER_POLICY,
      sandbox: TOURS_EMBED_SANDBOX,
    });
  });

  it('gives other hosts the other-host sandbox', () => {
    expect(tourFrameAttrs(KUULA)).toEqual({
      src: KUULA,
      allow: TOUR_FRAME_ALLOW,
      referrerPolicy: TOUR_FRAME_REFERRER_POLICY,
      sandbox: OTHER_TOUR_SANDBOX,
    });
    expect(tourFrameAttrs('https://evil.example/tour').sandbox).toBe(OTHER_TOUR_SANDBOX);
    expect(tourFrameAttrs(`https://x.tours.360ghar.com/embed/${UUID}`).sandbox).toBe(OTHER_TOUR_SANDBOX);
  });

  it.each([
    'https://360ghar.com/property/182/virtual-tour',
    'https://www.360ghar.com/blog',
    'https://360GHAR.com:443/property/182',
  ])('gives %s, a URL on the origin of this site, no allow-same-origin', (url) => {
    expect(tourFrameAttrs(url).sandbox).toBe(SITE_ORIGIN_TOUR_SANDBOX);
  });

  it('keeps allow-same-origin for other 360ghar.com hosts, which have another origin', () => {
    expect(tourFrameAttrs(`${TOURS_ORIGIN}/view/${UUID}`).sandbox).toBe(OTHER_TOUR_SANDBOX);
    expect(tourFrameAttrs('https://vr.360ghar.com/t/1').sandbox).toBe(OTHER_TOUR_SANDBOX);
    expect(tourFrameAttrs('https://360ghar.com:8443/x').sandbox).toBe(OTHER_TOUR_SANDBOX);
  });

  it('does not throw for an empty or unparsable URL, and still sandboxes it', () => {
    expect(tourFrameAttrs('').sandbox).toBe(OTHER_TOUR_SANDBOX);
    expect(tourFrameAttrs('::not a url::').sandbox).toBe(OTHER_TOUR_SANDBOX);
  });
});

describe('tourOpenUrl', () => {
  it('sends a tours embed to the full viewer', () => {
    expect(tourOpenUrl(TOURS_EMBED)).toBe(`${TOURS_ORIGIN}/view/${UUID}`);
    expect(tourOpenUrl(`${TOURS_EMBED}/?scene=2#hall`)).toBe(`${TOURS_ORIGIN}/view/${UUID}`);
  });

  it('keeps other URLs unchanged', () => {
    expect(tourOpenUrl(KUULA)).toBe(KUULA);
    expect(tourOpenUrl(`${TOURS_ORIGIN}/view/${UUID}`)).toBe(`${TOURS_ORIGIN}/view/${UUID}`);
    expect(tourOpenUrl('')).toBe('');
  });
});

/** A plain stand-in for an iframe. Vitest runs in node, so there is no DOM. */
function fakeFrame() {
  const calls: Array<[string, string]> = [];
  const el: TourFrameTarget = {
    src: '',
    title: '',
    allow: '',
    referrerPolicy: '',
    allowFullscreen: false,
    setAttribute(name: string, value: string) {
      calls.push([name, value]);
    },
  };
  return { el, calls };
}

describe('applyTourFrame', () => {
  it('writes the tours contract and the sandbox to a tours embed frame', () => {
    const { el, calls } = fakeFrame();
    applyTourFrame(el, TOURS_EMBED, '360° virtual tour: Flat');
    expect(calls).toEqual([['sandbox', TOURS_EMBED_SANDBOX]]);
    expect(el.src).toBe(TOURS_EMBED);
    expect(el.allow).toBe(TOUR_FRAME_ALLOW);
    expect(el.referrerPolicy).toBe(TOUR_FRAME_REFERRER_POLICY);
    expect(el.title).toBe('360° virtual tour: Flat');
    expect(el.allowFullscreen).toBe(true);
  });

  it('writes the other-host sandbox to a frame on another host', () => {
    const { el, calls } = fakeFrame();
    applyTourFrame(el, KUULA, 'Tour');
    expect(calls).toEqual([['sandbox', OTHER_TOUR_SANDBOX]]);
    expect(el.src).toBe(KUULA);
    expect(el.allow).toBe(TOUR_FRAME_ALLOW);
    expect(el.referrerPolicy).toBe(TOUR_FRAME_REFERRER_POLICY);
    expect(el.title).toBe('Tour');
    expect(el.allowFullscreen).toBe(true);
  });

  it('writes the site-origin sandbox to a frame on the origin of this site', () => {
    const { el, calls } = fakeFrame();
    applyTourFrame(el, 'https://360ghar.com/property/182', 'Tour');
    expect(calls).toEqual([['sandbox', SITE_ORIGIN_TOUR_SANDBOX]]);
    expect(el.src).toBe('https://360ghar.com/property/182');
  });

  it('does not throw for an empty or unparsable URL and still writes a sandbox', () => {
    for (const url of ['', 'not a url']) {
      const { el, calls } = fakeFrame();
      expect(() => applyTourFrame(el, url, 'Tour')).not.toThrow();
      expect(calls).toEqual([['sandbox', OTHER_TOUR_SANDBOX]]);
      expect(el.src).toBe(url);
    }
  });
});

describe('TourFrame', () => {
  it('renders a tours embed with the contract attributes and the sandbox', () => {
    const html = renderToStaticMarkup(<TourFrame url={TOURS_EMBED} title="Tour: Flat" className="pv-frame" />);
    expect(html).toContain(`src="${TOURS_EMBED}"`);
    expect(html).toContain(`allow="${TOUR_FRAME_ALLOW}"`);
    expect(html).toMatch(new RegExp(`referrerpolicy="${TOUR_FRAME_REFERRER_POLICY}"`, 'i'));
    expect(html).toContain(`sandbox="${TOURS_EMBED_SANDBOX}"`);
    expect(html).toContain('title="Tour: Flat"');
    expect(html).toContain('class="pv-frame"');
    expect(html).toMatch(/allowfullscreen/i);
  });

  it('renders a Kuula tour with the other-host sandbox', () => {
    const html = renderToStaticMarkup(<TourFrame url="https://kuula.co/share/collection/7abcd" title="Tour" />);
    expect(html).toContain('src="https://kuula.co/share/collection/7abcd"');
    expect(html).toContain(`allow="${TOUR_FRAME_ALLOW}"`);
    expect(html).toMatch(new RegExp(`referrerpolicy="${TOUR_FRAME_REFERRER_POLICY}"`, 'i'));
    expect(html).toContain(`sandbox="${OTHER_TOUR_SANDBOX}"`);
  });

  it('renders a URL on the origin of this site with the site-origin sandbox', () => {
    const html = renderToStaticMarkup(<TourFrame url="https://360ghar.com/property/182" title="Tour" />);
    expect(html).toContain(`sandbox="${SITE_ORIGIN_TOUR_SANDBOX}"`);
    expect(html).not.toContain('allow-same-origin');
  });
});

/** The text of a file, relative to this folder. */
function source(name: string): string {
  return readFileSync(new URL(name.startsWith('.') ? name : `./${name}`, import.meta.url), 'utf8');
}

/** A named import of `name` from `from`, with single quotes, as the code style writes it. Case-sensitive (D14). */
function importsFrom(name: string, from: string): RegExp {
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`import\\s*\\{[^}]*\\b${esc(name)}\\b[^}]*\\}\\s*from\\s*'${esc(from)}'`);
}

const SRC = fileURLToPath(new URL('../../', import.meta.url));

/** Every file under src/, as paths relative to src/ with forward slashes. Skips the generated src/pages/hi/. */
function srcFiles(dir = SRC): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(SRC, full).split('\\').join('/');
    if (rel === 'pages/hi') continue;
    if (statSync(full).isDirectory()) out.push(...srcFiles(full));
    else out.push(rel);
  }
  return out;
}

describe('the tour frame contract is used where tours render', () => {
  it('the gallery renders TourFrame and opens tours embeds on the tours viewer', () => {
    const src = source('Gallery.tsx');
    expect(src).toMatch(importsFrom('TourFrame', './TourEmbed'));
    expect(src).toMatch(importsFrom('tourOpenUrl', './tourFrame'));
    expect(src).toContain('<TourFrame');
    expect(src).toContain('tourOpenUrl(');
    expect(src).not.toContain('src={media.tour}');
  });

  it('the virtual tour page script calls applyTourFrame and has no frame rules of its own', () => {
    const src = source('VirtualTourPage.astro');
    expect(src).toMatch(importsFrom('applyTourFrame', './tourFrame'));
    expect(src).toMatch(importsFrom('tourOpenUrl', './tourFrame'));
    expect(src).toContain('applyTourFrame(');
    expect(src).toContain('tourOpenUrl(tour)');
    expect(src).not.toContain('sandbox');
    expect(src).not.toMatch(/\bf\.(src|allow|title|allowFullscreen)\s*=/);
  });

  it.each(['load.ts', 'loadTour.ts'])('%s passes the API record through withSafeTour', (name) => {
    const src = source(name);
    expect(src).toMatch(importsFrom('withSafeTour', './tourFrame'));
    expect(src).toContain('withSafeTour(');
  });

  it.each([
    ['../account/Account.tsx', '!p.virtual_tour_url'],
    ['../post-property/PostProperty.tsx', '!done.virtual_tour_url'],
  ])('%s decides "no tour" with listingTourUrl, the rule of the property pages', (name, rawGuard) => {
    const src = source(name);
    expect(src).toMatch(importsFrom('listingTourUrl', '@/features/property/tourFrame'));
    expect(src).toContain('!listingTourUrl(');
    expect(src).not.toContain(rawGuard);
  });

  it('the post-property success sheet takes tour_id from the loaded listing, because PUT returns none', () => {
    expect(source('../post-property/PostProperty.tsx')).toContain('tour_id: done.tour_id ?? existing.data?.tour_id');
  });

  it('only tourFrame.ts holds the iframe allow literal (tests excepted)', () => {
    const files = srcFiles();
    expect(files).toContain('features/property/Gallery.tsx');
    const hits = files.filter((rel) => !/\.test\./.test(rel) && readFileSync(join(SRC, rel), 'utf8').includes('xr-spatial-tracking'));
    expect(hits).toEqual(['features/property/tourFrame.ts']);
  });
});

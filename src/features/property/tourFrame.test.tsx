import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TourFrame } from './TourEmbed';
import {
  TOUR_FRAME_ALLOW,
  TOUR_FRAME_REFERRER_POLICY,
  TOURS_EMBED_SANDBOX,
  TOURS_ORIGIN,
  applyTourFrame,
  safeTourUrl,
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

  it('does not sandbox other hosts', () => {
    expect(tourFrameAttrs(KUULA)).toEqual({
      src: KUULA,
      allow: TOUR_FRAME_ALLOW,
      referrerPolicy: TOUR_FRAME_REFERRER_POLICY,
      sandbox: null,
    });
    expect(tourFrameAttrs(`https://x.tours.360ghar.com/embed/${UUID}`).sandbox).toBeNull();
  });

  it('does not throw for an empty or unparsable URL', () => {
    expect(tourFrameAttrs('').sandbox).toBeNull();
    expect(tourFrameAttrs('::not a url::').sandbox).toBeNull();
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

  it('writes no sandbox to a frame on another host', () => {
    const { el, calls } = fakeFrame();
    applyTourFrame(el, KUULA, 'Tour');
    expect(calls).toEqual([]);
    expect(el.src).toBe(KUULA);
    expect(el.allow).toBe(TOUR_FRAME_ALLOW);
    expect(el.referrerPolicy).toBe(TOUR_FRAME_REFERRER_POLICY);
    expect(el.title).toBe('Tour');
    expect(el.allowFullscreen).toBe(true);
  });

  it('does not throw for an empty or unparsable URL and writes no sandbox', () => {
    for (const url of ['', 'not a url']) {
      const { el, calls } = fakeFrame();
      expect(() => applyTourFrame(el, url, 'Tour')).not.toThrow();
      expect(calls).toEqual([]);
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

  it('renders a Kuula tour with no sandbox attribute at all', () => {
    const html = renderToStaticMarkup(<TourFrame url="https://kuula.co/share/collection/7abcd" title="Tour" />);
    expect(html).toContain('src="https://kuula.co/share/collection/7abcd"');
    expect(html).toContain(`allow="${TOUR_FRAME_ALLOW}"`);
    expect(html).toMatch(new RegExp(`referrerpolicy="${TOUR_FRAME_REFERRER_POLICY}"`, 'i'));
    expect(html).not.toContain('sandbox');
  });
});

/** The text of a file in this folder. */
function source(name: string): string {
  return readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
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

  it('only tourFrame.ts holds the iframe allow literal (tests excepted)', () => {
    const files = srcFiles();
    expect(files).toContain('features/property/Gallery.tsx');
    const hits = files.filter((rel) => !/\.test\./.test(rel) && readFileSync(join(SRC, rel), 'utf8').includes('xr-spatial-tracking'));
    expect(hits).toEqual(['features/property/tourFrame.ts']);
  });
});

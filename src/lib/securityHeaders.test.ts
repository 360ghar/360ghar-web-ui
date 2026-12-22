import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOURS_ORIGIN } from '@/features/property/tourFrame';
import { SAME_ORIGIN_FRAME_HEADERS, SAME_ORIGIN_FRAME_PATH, SECURITY_HEADERS } from './securityHeaders';

/**
 * Guards the tour frame. Property pages frame https://tours.360ghar.com/embed/{tourId}, and the frame asks for
 * fullscreen, gyroscope, accelerometer and WebXR. These checks fail when a later Content-Security-Policy or
 * Permissions-Policy blocks the frame or those features. The helpers are test code only (plan decision D3).
 */
const FRAME_FEATURES = ['fullscreen', 'xr-spatial-tracking', 'accelerometer', 'gyroscope'];
/** A sample frame URL on the tours host. */
const TOURS_FRAME = `${TOURS_ORIGIN}/embed/3f2b8c1e-9a4d-4e6f-8b2a-1c5d7e9f0a3b`;

/** The value of a header, with the name matched without case. */
function headerValue(headers: Record<string, string>, name: string): string | undefined {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

/** CSP directives by lower-case name. The first directive of a name wins, as in browsers. */
function cspDirectives(policy: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const part of policy.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (!name) continue;
    const key = name.toLowerCase();
    if (!out.has(key)) out.set(key, sources);
  }
  return out;
}

/** CSP3 scheme match: the same scheme, or the secure upgrade of it (http source, https URL). */
function schemeMatches(sourceScheme: string, url: URL): boolean {
  const scheme = url.protocol.slice(0, -1);
  return sourceScheme === scheme || (sourceScheme === 'http' && scheme === 'https') || (sourceScheme === 'ws' && scheme === 'wss');
}

/** True when one CSP source expression matches the URL (keywords never match a cross-origin frame). */
function sourceMatches(source: string, url: URL): boolean {
  const s = source.toLowerCase();
  if (s === '*') return url.protocol === 'https:' || url.protocol === 'http:';
  const schemeOnly = /^([a-z][a-z0-9+.-]*):$/.exec(s);
  if (schemeOnly) return schemeMatches(schemeOnly[1]!, url);
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([a-z0-9.-]+)(?::(\d+|\*))?(\/[^?#]*)?$/.exec(s);
  if (!m) return false;
  const [, scheme, wildcard, host, port, path] = m;
  if (scheme ? !schemeMatches(scheme, url) : url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (!(wildcard ? url.hostname.endsWith(`.${host}`) : url.hostname === host)) return false;
  const urlPort = url.port || (url.protocol === 'https:' ? '443' : '80');
  if (port && port !== '*' && port !== urlPort && !(port === '80' && urlPort === '443')) return false;
  if (path && path !== '/') return path.endsWith('/') ? url.pathname.startsWith(path) : url.pathname === path;
  return true;
}

/** True when the CSP lets the page frame the URL: frame-src, else child-src, else default-src, else no limit. */
function cspAllowsFrame(policy: string | undefined, frameUrl: string): boolean {
  if (policy === undefined) return true;
  const d = cspDirectives(policy);
  const sources = d.get('frame-src') ?? d.get('child-src') ?? d.get('default-src');
  if (sources === undefined) return true;
  const target = new URL(frameUrl);
  return sources.some((s) => sourceMatches(s, target));
}

/** Permissions-Policy allowlists by feature, for example "gyroscope=(self)" gives gyroscope -> ["self"]. */
function permissionsPolicy(policy: string | undefined): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (policy === undefined) return out;
  for (const part of policy.split(',')) {
    const m = /^\s*([a-z0-9-]+)\s*=\s*(\*|\(([^)]*)\)|self|"[^"]*")\s*$/i.exec(part);
    if (!m) continue;
    const [, feature, whole, inner] = m;
    const list = whole === '*' ? ['*'] : inner !== undefined ? inner.trim().split(/\s+/).filter(Boolean) : [whole!];
    out.set(feature!.toLowerCase(), list);
  }
  return out;
}

/**
 * Features that the policy denies to a frame of the origin. A listed feature must name * or the origin: "(self)"
 * and "()" block a cross-origin frame even when the iframe allow attribute asks for the feature.
 */
function deniedFrameFeatures(policy: string | undefined, origin: string): string[] {
  const pp = permissionsPolicy(policy);
  return FRAME_FEATURES.filter((f) => {
    const list = pp.get(f);
    return list !== undefined && !list.includes('*') && !list.includes(`"${origin}"`);
  });
}

/** The header lines of the `/*` block of public/_headers. */
function headersFileBlock(text: string): Record<string, string> {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === '/*');
  expect(start, 'public/_headers has a /* block').toBeGreaterThanOrEqual(0);
  const out: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    const m = /^\s+([A-Za-z0-9-]+):\s*(.*?)\s*$/.exec(line);
    if (!m) break;
    out[m[1]!] = m[2]!;
  }
  return out;
}

/** The rules of public/_headers by path: the headers that a rule sets and the names that it removes with "! ". */
function headersFileRules(text: string): Map<string, { set: Record<string, string>; unset: string[] }> {
  const rules = new Map<string, { set: Record<string, string>; unset: string[] }>();
  let rule: { set: Record<string, string>; unset: string[] } | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      rule = { set: {}, unset: [] };
      rules.set(line.trim(), rule);
      continue;
    }
    const unset = /^\s+!\s+([A-Za-z0-9-]+)\s*$/.exec(line);
    if (unset) rule?.unset.push(unset[1]!);
    const m = /^\s+([A-Za-z0-9-]+):\s*(.*?)\s*$/.exec(line);
    if (m && rule) rule.set[m[1]!] = m[2]!;
  }
  return rules;
}

/** The [headers.values] of the [[headers]] block for "/*" in netlify.toml. */
function netlifyBlock(text: string): Record<string, string> {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s*for\s*=\s*"\/\*"\s*$/.test(l));
  expect(start, 'netlify.toml has a [[headers]] block for "/*"').toBeGreaterThanOrEqual(0);
  const out: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\s*\[headers\.values\]\s*$/.test(line)) continue;
    const m = /^\s*([A-Za-z0-9-]+)\s*=\s*"(.*)"\s*$/.exec(line);
    if (!m) break;
    out[m[1]!] = m[2]!;
  }
  return out;
}

describe('SECURITY_HEADERS and the tour frame', () => {
  it('has no CSP that blocks a tours.360ghar.com frame', () => {
    expect(cspAllowsFrame(headerValue(SECURITY_HEADERS, 'Content-Security-Policy'), TOURS_FRAME)).toBe(true);
  });

  it('has a Permissions-Policy that does not deny the tour frame features', () => {
    expect(deniedFrameFeatures(headerValue(SECURITY_HEADERS, 'Permissions-Policy'), TOURS_ORIGIN)).toEqual([]);
  });
});

describe('frame headers (plan D27)', () => {
  const headersFile = () => readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');

  it('no page of the site can load in a frame, also not in a frame of this site', () => {
    expect(headerValue(SECURITY_HEADERS, 'X-Frame-Options')).toBe('DENY');
    const csp = cspDirectives(headerValue(SECURITY_HEADERS, 'Content-Security-Policy') ?? '');
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    // Only frame-ancestors: the policy does not limit what a page loads or frames.
    expect([...csp.keys()]).toEqual(['frame-ancestors']);
  });

  it('lets only this origin frame /blueprint3d/, and removes the values of /* first', () => {
    const rule = headersFileRules(headersFile()).get(SAME_ORIGIN_FRAME_PATH);
    expect(rule).toBeDefined();
    expect(rule!.unset.sort()).toEqual(['Content-Security-Policy', 'X-Frame-Options']);
    expect(rule!.set).toEqual(SAME_ORIGIN_FRAME_HEADERS);
    expect(SAME_ORIGIN_FRAME_HEADERS).toEqual({ 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "frame-ancestors 'self'" });
  });

  it('has no other rule that changes a frame header', () => {
    const frameHeaders = ['x-frame-options', 'content-security-policy'];
    for (const [path, rule] of headersFileRules(headersFile())) {
      if (path === '/*' || path === SAME_ORIGIN_FRAME_PATH) continue;
      expect(Object.keys(rule.set).map((h) => h.toLowerCase()).filter((h) => frameHeaders.includes(h)), path).toEqual([]);
      expect(rule.unset.map((h) => h.toLowerCase()).filter((h) => frameHeaders.includes(h)), path).toEqual([]);
    }
  });

  it('the design blueprint tool frames a page under /blueprint3d/, the one framable folder', () => {
    const src = readFileSync(new URL('../features/tools/blueprint/Blueprint.tsx', import.meta.url), 'utf8');
    const frameSrc = /const SRC = '([^']+)'/.exec(src)?.[1];
    expect(frameSrc).toBeDefined();
    expect(frameSrc!.startsWith(SAME_ORIGIN_FRAME_PATH.slice(0, -1))).toBe(true);
  });
});

describe('SECURITY_HEADERS and the static header files', () => {
  it('equals the /* block of public/_headers', () => {
    const text = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
    expect(headersFileBlock(text)).toEqual(SECURITY_HEADERS);
  });

  it('equals the /* block of netlify.toml', () => {
    const text = readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
    expect(netlifyBlock(text)).toEqual(SECURITY_HEADERS);
  });
});

// The real headers have no CSP, so these synthetic cases make sure that the guards above can fail.
describe('frame guard helpers', () => {
  it.each([
    ["frame-src 'self'", false],
    ["frame-src 'none'", false],
    ["default-src 'self'", false],
    ["default-src 'self'; frame-src https://kuula.co", false],
    ['frame-src https://tours.360ghar.com.evil.test', false],
    ['frame-src https://360ghar.com', false],
    ['frame-src https://tours.360ghar.com:8443', false],
    ["default-src 'self'; frame-src https://tours.360ghar.com/view/", false],
    ["child-src 'self'; default-src *", false],
    ["default-src 'none'; child-src https://tours.360ghar.com", true],
    ["default-src 'self'; frame-src https://tours.360ghar.com/embed/", true],
    ["default-src 'self'; frame-src *.360ghar.com", true],
    ["default-src 'self'; frame-src https:", true],
    ['frame-src *', true],
    ['frame-src http://tours.360ghar.com', true],
    ["script-src 'self'", true],
  ])('CSP "%s" allows the tours frame: %s', (policy, allowed) => {
    expect(cspAllowsFrame(policy, TOURS_FRAME)).toBe(allowed);
  });

  it.each([
    ['gyroscope=(self)', ['gyroscope']],
    ['fullscreen=(), accelerometer=()', ['fullscreen', 'accelerometer']],
    ['xr-spatial-tracking=self', ['xr-spatial-tracking']],
    ['gyroscope=(self "https://tours.360ghar.com")', []],
    ['gyroscope=*', []],
    ['camera=(), microphone=(), geolocation=(self)', []],
  ])('Permissions-Policy "%s" denies %j', (policy, denied) => {
    expect(deniedFrameFeatures(policy, TOURS_ORIGIN)).toEqual(denied);
  });
});

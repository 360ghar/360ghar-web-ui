/** Property tests for sign-in: the return address never leaves the site and never comes back to a sign-in form. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MOBILE_RE } from '@/lib/phone';
import { dobProblem, entryHref, parseIdentifier, pathForStage, safeNext } from './flows';

const piece = fc.constantFrom('/', '//', '\\', '/\\', '\t', '\n', '..', '.', '%2f', '%5c', '@', ':', '?', '#', 'evil.io', 'https:', 'javascript:', 'login', 'register', 'auth/callback', 'reset-password', 'account', 'property/182', 'hi', 'next=', ' ');
const known = fc.tuple(fc.constantFrom('', '/hi', '/..//', '/.//', '/\t/', '/x/..'), fc.constantFrom('/login', '/register', '/auth/callback', '/forgot-password', '/reset-password', '/profile-completion', '/account', 'evil.io'), fc.constantFrom('', '?a=1', '#x')).map((p) => p.join(''));
const next = fc.oneof(known, fc.array(piece, { maxLength: 8 }).map((p) => `/${p.join('')}`), fc.array(piece, { maxLength: 8 }).map((p) => p.join('')), fc.string(), fc.webUrl());
const locale = fc.constantFrom('en' as const, 'hi' as const);
const FORMS = /^(\/hi)?\/(login|register|auth\/callback|forgot-password|reset-password|profile-completion)$/;

describe('the page after sign-in', () => {
  it('is always a page of this site, never a sign-in form, and is accepted again as it is', () => {
    return fc.assert(
      fc.property(next, locale, (raw, l) => {
        const to = safeNext(raw, l);
        for (const site of ['https://360ghar.com', 'http://localhost:4321']) {
          const url = new URL(to, `${site}/login?next=x`);
          expect(url.origin).toBe(site);
          expect(url.pathname).not.toMatch(FORMS);
          expect(url.pathname.startsWith('//')).toBe(false);
        }
        expect(safeNext(to, l)).toBe(to);
        const form = new URL(entryHref('/register', l, raw || null), 'https://360ghar.com');
        expect(form.pathname).toBe(l === 'hi' ? '/hi/register' : '/register');
        if (raw) expect(form.searchParams.get('next')).toBe(to);
        expect(new URL(pathForStage('profile_completion', to, l), 'https://360ghar.com').searchParams.get('next')).toBe(to);
      }),
      { numRuns: 2000 },
    );
  });
});

describe('the sign-in name', () => {
  it('is an email or an Indian mobile number, or it is refused', () => {
    return fc.assert(
      fc.property(fc.oneof(fc.string(), fc.emailAddress(), fc.emailAddress().map((e) => e.toUpperCase()), fc.stringMatching(/^\+?[\d ()-]{9,16}$/)), (raw) => {
        const id = parseIdentifier(raw);
        if (!id) return;
        expect(parseIdentifier(` ${id.value} `)).toEqual(id);
        if (id.kind === 'phone') {
          expect(id.value).toMatch(MOBILE_RE);
          expect(id.e164).toBe(`+91${id.value}`);
        } else expect(id.value).toBe(id.value.toLowerCase());
      }),
    );
  });
});

describe('the date of birth', () => {
  it('opens on the 18th birthday and closes after age 120, on any day', () => {
    const day = fc.record({ y: fc.integer({ min: 2024, max: 2060 }), m: fc.integer({ min: 1, max: 12 }), d: fc.integer({ min: 1, max: 28 }) });
    const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return fc.assert(
      fc.property(day, fc.integer({ min: 0, max: 23 }), ({ y, m, d }, hour) => {
        const at = (shift: number) => new Date(y, m - 1, d + shift, hour);
        expect(dobProblem(iso(y - 18, m, d), at(0))).toBeNull();
        expect(dobProblem(iso(y - 18, m, d), at(-1))).toBe('young');
        expect(dobProblem(iso(y - 121, m, d), at(-1))).toBeNull();
        expect(dobProblem(iso(y - 121, m, d), at(0))).toBe('old');
      }),
    );
  });
});

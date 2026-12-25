import { describe, expect, it, vi } from 'vitest';
import { BUDGETS } from '@/features/search/filters';
import { landingCopy } from '@/features/landing/copy';
import { CITIES, INTENTS, TYPE_SEGMENTS, parseLanding, type Facet } from '@/features/landing/model';
import type { Vars } from './tFrom';

/** Every text the site filled, with the slots that got no value (`fill` prints those as nothing). */
const filled = vi.hoisted(() => new Map<string, Set<string>>());
vi.mock('./tFrom', async (original) => {
  const real = await original<typeof import('./tFrom')>();
  return {
    ...real,
    fill: (text: string, vars?: Vars) => {
      const missing = filled.get(text) ?? new Set();
      for (const [, slot] of text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) if (vars?.[slot!] === undefined) missing.add(slot!);
      filled.set(text, missing);
      return real.fill(text, vars);
    },
  };
});

const files = import.meta.glob<{ default: unknown }>('./locales/*/*.json', { eager: true });

/** Every text of a dictionary: its path and its `{{slots}}`. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, (node.match(/\{\{\s*\w+\s*\}\}/g) ?? []).map((s) => s.replace(/\s/g, '')).sort().join()]];
  return Object.entries(node as object).flatMap(([k, v]) => texts(v, `${path}.${k}`));
}

const strings = (node: unknown): string[] => (typeof node === 'string' ? [node] : Object.values(node as object).flatMap(strings));

describe('Hindi and English texts', () => {
  const names = Object.keys(files).filter((f) => f.includes('/en/'));

  it('exist for the same files', () => {
    expect(names.length).toBeGreaterThan(5);
    expect(Object.keys(files).filter((f) => f.includes('/hi/')).sort()).toEqual(names.map((f) => f.replace('/en/', '/hi/')).sort());
  });

  it.each(names)('%s: same keys, same slots', (name) => {
    const en = texts(files[name]!.default);
    const hi = texts(files[name.replace('/en/', '/hi/')]!.default);
    expect(hi.map(([k]) => k).sort()).toEqual(en.map(([k]) => k).sort());
    // Hindi landing texts take other word forms on purpose: the next test checks their slots.
    if (!name.endsWith('/landing.json')) expect(Object.fromEntries(hi)).toEqual(Object.fromEntries(en));
  });

  it('landing.json: every slot of every text gets a value on every kind of landing page', () => {
    const facets: (Facet | undefined)[] = [
      undefined,
      ...[1, 2, 3, 4, 5].map((bhk): Facet => ({ kind: 'bhk', bhk })),
      ...Object.keys(BUDGETS).map((key): Facet => ({ kind: 'budget', key })),
      { kind: 'amenity', slug: 'gym', title: 'Gym' },
    ];
    for (const city of Object.keys(CITIES))
      for (const intent of INTENTS)
        for (const type of Object.keys(TYPE_SEGMENTS)) {
          const l = parseLanding(city, intent, type);
          if (l) for (const facet of facets) for (const locale of ['en', 'hi'] as const) landingCopy(l, facet, locale);
        }
    const wrong = names
      .filter((f) => f.endsWith('/landing.json'))
      .flatMap((f) => [f, f.replace('/en/', '/hi/')])
      .flatMap((f) => strings(files[f]!.default).map((text) => ({ text, missing: [...(filled.get(text) ?? ['never shown'])] })))
      .filter((x) => x.missing.length > 0);
    expect(wrong).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';

const files = import.meta.glob<{ default: unknown }>('./locales/*/*.json', { eager: true });

const landing = Object.values(import.meta.glob<string>(['../features/landing/**/*.ts', '!**/*.test.ts'], { eager: true, query: '?raw', import: 'default' })).join('\n');

/** Every text of a dictionary: its path and the `{{slots}}` it fills. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, (node.match(/\{\{\s*\w+\s*\}\}/g) ?? []).map((s) => s.replace(/\s/g, '')).sort().join()]];
  return Object.entries(node as object).flatMap(([k, v]) => texts(v, `${path}.${k}`));
}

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
    // Hindi landing texts take other word forms on purpose: there, each slot must be one the landing code fills.
    if (!name.endsWith('/landing.json')) return expect(Object.fromEntries(hi)).toEqual(Object.fromEntries(en));
    const slots = new Set([...en, ...hi].flatMap(([, s]) => s.split(',')).filter(Boolean).map((s) => s.slice(2, -2)));
    expect([...slots].filter((s) => !new RegExp(`\\b${s}\\b`).test(landing))).toEqual([]);
  });
});

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { citySlug, isNoindexLocality, isThinLocality, localitySlug } from './slugs';

describe('slugs', () => {
  it('maps city names to URL slugs', () => {
    expect(citySlug('Gurugram')).toBe('gurgaon');
    expect(citySlug(' New Delhi ')).toBe('new-delhi');
  });

  it('builds the canonical locality slug', () => {
    expect(localitySlug({ slug: 'dlf-phase-1', city: 'Gurugram' })).toBe('dlf-phase-1-gurgaon');
  });

  it('treats scraped and seed-invented names as thin, and unknown places as noindex', () => {
    expect(isThinLocality({ name: 'projects in dlf phase 1' })).toBe(true);
    expect(isThinLocality({ name: 'HUDA Sector 12' })).toBe(true);
    expect(isThinLocality({ name: 'DLF Phase 1' })).toBe(false);
    expect(isNoindexLocality(null)).toBe(true);
  });
});

/**
 * Property pages must not load features/localities/data.ts: it loads the overview index, and on Cloudflare
 * Workers every cold start of a route that imports it parses that file inside the request's CPU time. This follows
 * the runtime imports (`@/` and relative, not `import type`) from each property route to every module it reaches.
 */
describe('property pages stay off the locality data', () => {
  const EXT = ['', '.ts', '.tsx', '.astro', '.json', '/index.ts', '/index.tsx'];
  const resolveFrom = (from: string, spec: string): string | null => {
    const base = spec.startsWith('@/') ? join('src', spec.slice(2)) : spec.startsWith('.') ? join(dirname(from), spec) : null;
    if (!base) return null;
    for (const e of EXT) if (existsSync(base + e) && statSync(base + e).isFile()) return base + e;
    return null;
  };
  // Block comments and whole-line `//` comments are removed first, as in src/lib/clientImports.test.ts. `import type`
  // is erased at build. `import { type A }` stays: with verbatimModuleSyntax the module still loads.
  const importsOf = (code: string) =>
    [...code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:^|[\s;}])(?:import|export)\s+(type\s+)?(?:[\w*${}\s,]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)]
      .filter((m) => !m[1])
      .map((m) => m[2] ?? m[3]!);
  const reach = (entry: string) => {
    const seen = new Set<string>();
    const stack = [entry];
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      if (f.endsWith('.json')) continue;
      for (const spec of importsOf(readFileSync(f, 'utf8'))) {
        const r = resolveFrom(f, spec);
        if (r) stack.push(r);
      }
    }
    return seen;
  };
  const routes = readdirSync('src/pages/property', { recursive: true })
    .map((n) => join('src/pages/property', String(n)))
    .filter((f) => /\.(astro|ts)$/.test(f));

  it('finds the property routes', () => {
    expect(routes).toContain(join('src/pages/property', '[id].astro'));
  });

  it('reads only the imports that load a module at runtime', () => {
    const code = [
      "// import { ALL_LOCALITIES } from '@/features/localities/data';",
      "  // export * from './data';",
      "/* import { x } from './block' */",
      "import type { Locality } from './erased';",
      "import { type Locality as L } from './kept-for-verbatim-module-syntax';",
      "import { citySlug } from '@/features/localities/slugs';",
      "import './side-effect';",
      "export { a } from './reexport';",
      "const url = 'https://example.com/a'; const lazy = () => import('./lazy');",
    ].join('\n');
    expect(importsOf(code)).toEqual([
      './kept-for-verbatim-module-syntax',
      '@/features/localities/slugs',
      './side-effect',
      './reexport',
      './lazy',
    ]);
  });

  routes.push('src/pages/locality/[slug]/[intent].astro');
  it.each(routes)('%s does not reach localities/data.ts or localities.json', (route) => {
    const hits = [...reach(route)].filter((f) => f.endsWith(join('features', 'localities', 'data.ts')) || f.endsWith(join('data', 'localities.json')));
    expect(hits).toEqual([]);
  });
});

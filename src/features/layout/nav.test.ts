import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COPY } from '@/features/home/copy';
import { TOOLS as REGISTRY } from '@/features/tools/registry';
import { DATA_HUB, FOOTER, HELD_DATA, PRIMARY, TOOLS } from './nav';

const HELD = ['/project', ...HELD_DATA.map((l) => l.href)];

describe('links to pages whose data is under review', () => {
  it('are not in the header, the tool cards or the property page', () => {
    const shown = [
      ...[...PRIMARY, ...DATA_HUB.links, ...TOOLS.links].map((l) => l.href),
      ...REGISTRY.map((t) => t.route),
      ...[COPY.en, COPY.hi].flatMap((c) => c.toolsets.flatMap((g) => g.tools.map((t) => t.href))),
    ];
    expect(shown.filter((href) => HELD.includes(href))).toEqual([]);

    const property = ['PropertyPage.astro', 'DataHubPanels.tsx'].map((f) => readFileSync(`src/features/property/${f}`, 'utf8')).join('\n');
    expect(HELD.filter((href) => property.includes(`'${href}'`) || property.includes(`\`${href}/`))).toEqual([]);
  });

  it('stay in the footer, so the pages keep a link', () => {
    const footer = FOOTER.flatMap((g) => g.links.map((l) => l.href));
    for (const { href } of HELD_DATA) expect(footer).toContain(href);
  });
});

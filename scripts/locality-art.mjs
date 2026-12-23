import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayName, localitySlug } from '../src/features/localities/slugs.ts';
import { kindForEntity, placeScene } from '../src/features/localities/vignette.ts';
import { compactPath } from '../src/ui/paper/compact.ts';

// Both languages, both intents and the overview reuse one geometry file.
// Labels and the SVG wrapper still come from the HTML render.
export function writeLocalityArt(client) {
  const out = join(fileURLToPath(client), 'art', 'localities');
  mkdirSync(out, { recursive: true });
  const rows = JSON.parse(readFileSync(new URL('../src/data/localities.json', import.meta.url), 'utf8'));
  for (const l of rows) {
    const seed = localitySlug(l);
    if (!/^[a-z0-9-]+$/.test(seed)) continue;
    const scene = placeScene(kindForEntity(l.entityType), seed, l.entityType === 'sector' ? displayName(l.name) : undefined);
    for (const layer of scene.layers) {
      layer.cut = layer.cut.map((d) => compactPath(d));
      layer.solid = layer.solid.map((d) => compactPath(d));
    }
    writeFileSync(join(out, seed + '.json'), JSON.stringify(scene));
  }
}

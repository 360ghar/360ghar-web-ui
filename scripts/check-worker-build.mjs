import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = 'dist/client';
const files = readdirSync(root, { recursive: true }).filter((f) => statSync(join(root, f)).isFile());
const large = files.filter((f) => statSync(join(root, f)).size > 25 * 1024 ** 2);
if (files.length > 20000 || large.length) throw new Error('Workers Free asset limits exceeded: ' + files.length + ' files, oversized: ' + large.join(', '));
for (const name of ['static', 'localities']) {
  const xml = readFileSync(join(root, 'sitemap-' + name + '.xml'), 'utf8');
  if (!xml.includes('<url>') || !xml.includes('hreflang="hi"')) throw new Error('Incomplete sitemap for ' + name);
}
if (!files.includes('art/localities/sector-56-gurgaon.json')) throw new Error('Missing locality art');
const run = spawnSync('node_modules/.bin/wrangler', ['deploy', '--dry-run'], { encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
const size = Number(run.stdout?.match(/gzip:\s*([\d.]+) KiB/)?.[1]);
if (run.status !== 0 || !size || size > 3072) throw new Error('Check Workers Free 3 MiB upload limit: ' + (run.stderr || run.stdout?.slice(-512)));
console.log('Workers Free build checks passed.', { assets: files.length, gzipKiB: size });

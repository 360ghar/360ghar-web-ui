import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { pilotLayouts } from './locality-pilot.mjs';
import { localitySlug } from '../src/features/localities/slugs.ts';

const root = 'dist/client';
const files = readdirSync(root, { recursive: true }).filter((f) => statSync(join(root, f)).isFile());
const large = files.filter((f) => statSync(join(root, f)).size > 25 * 1024 ** 2);
if (files.length > 20000 || large.length) throw new Error('Workers Free asset limits exceeded: ' + files.length + ' files, oversized: ' + large.join(', '));
for (const name of ['static', 'localities']) {
  const xml = readFileSync(join(root, 'sitemap-' + name + '.xml'), 'utf8');
  if (!xml.includes('<url>') || !xml.includes('hreflang="hi"')) throw new Error('Incomplete sitemap for ' + name);
}
const rows = JSON.parse(readFileSync(new URL('../src/data/localities.json', import.meta.url), 'utf8'));
const expected = rows.map(localitySlug).filter((slug) => /^[a-z0-9-]+$/.test(slug));
const assets = new Set(files);
const missing = expected.filter((slug) => !assets.has(join('art', 'localities', slug + '.json')));
if (!expected.length || missing.length) throw new Error('Incomplete locality art: ' + missing.length + ' missing of ' + expected.length + ' expected. ' + missing.slice(0, 5).join(', '));
const layouts = [...pilotLayouts(rows)];
if (layouts.length !== 512 || files.some((f) => f.includes('locality-layout/'))) throw new Error('Unexpected pilot coverage or public HTML route');
for (const { path, asset } of layouts) {
  const html = readFileSync(join(root, asset), 'utf8');
  const en = path.replace(/^\/hi\//, '/');
  const other = path.startsWith('/hi/') ? en : '/hi' + path;
  const links = html.split('</head>')[0].match(/<link\b[^>]*>/g) ?? [];
  for (const lang of ['en', 'hi', 'x-default']) {
    const url = 'https://360ghar.com' + (lang === 'hi' ? '/hi' : '') + en;
    const tags = links.filter((tag) => tag.includes('rel="alternate"') && tag.includes('hreflang="' + lang + '"'));
    if (tags.length !== 1 || !tags[0].includes('href="' + url + '"')) throw new Error('Invalid ' + lang + ' alternate in ' + asset);
  }
  if (!html.includes('rel="canonical" href="https://360ghar.com' + path + '"')
      || !html.includes('href="' + other + '"') || html.includes('locality-layout/')
      || html.split('</head>')[0].includes('noindex') || !html.includes('SearchResults')) {
    throw new Error('Invalid locality layout: ' + asset);
  }
}
const run = spawnSync('node_modules/.bin/wrangler', ['deploy', '--dry-run'], { encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
const size = Number(run.stdout?.match(/Total Upload:\s*([\d.]+) KiB/)?.[1]);
if (run.status !== 0 || !size || size > 64 * 1024) throw new Error('Check Workers Free 64 MiB uncompressed upload limit: ' + (run.stderr || run.stdout?.slice(-512)));
console.log('Workers Free build checks passed.', { assets: files.length, uploadKiB: size });

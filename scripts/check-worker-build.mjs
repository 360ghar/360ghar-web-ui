import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { brotliCompressSync } from 'node:zlib';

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
// Astro.url names the file of a prerendered page: no link or tag may carry that address, in either language (pagePath in src/lib/i18n/locale.ts).
const fileUrl = files.filter((f) => f.endsWith('.html') && readFileSync(join(root, f), 'utf8').includes('/' + f.replace(/^hi\//, '') + '"'));
if (fileUrl.length) throw new Error(fileUrl.length + ' pages carry their own .html address: ' + fileUrl.slice(0, 5).join(', '));
// JavaScript of a page with all its islands, in KiB of brotli. Raise a limit only on purpose.
const PAGE_JS = { faq: 124, 'emi-calculator': 94, login: 143, 'post-property': 174 };
const imports = (file) => [...readFileSync(join(root, file), 'utf8').matchAll(/(?:from|import)\s*["'`](?:\.|\/_astro)\/([\w.-]+\.js)["'`]/g)].map((m) => '_astro/' + m[1]);
for (const [page, limit] of Object.entries(PAGE_JS)) {
  const html = readFileSync(join(root, page + '.html'), 'utf8');
  const entries = [...html.matchAll(/<script type="module" src="\/([^"]+)"|(?:component|renderer)-url="\/([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  const all = new Set(entries);
  for (const file of all) imports(file).forEach((next) => all.add(next));
  // scripts/flat-imports.mjs: an entry must name its whole graph, or the browser finds it one round trip at a time.
  const late = [...all].filter((file) => !entries.includes(file) && !entries.some((entry) => imports(entry).includes(file)));
  const kib = [...all].reduce((sum, file) => sum + brotliCompressSync(readFileSync(join(root, file))).length, 0) / 1024;
  if (!entries.length || late.length || kib > limit) throw new Error(`/${page} loads ${kib.toFixed(1)} KiB of JavaScript (limit ${limit}), found late: ${late.join(', ') || 'none'}`);
}
const run = spawnSync('node_modules/.bin/wrangler', ['deploy', '--dry-run'], { encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
const size = Number(run.stdout?.match(/Total Upload:\s*([\d.]+) KiB/)?.[1]);
if (run.status !== 0 || !size || size > 64 * 1024) throw new Error('Check Workers Free 64 MiB uncompressed upload limit: ' + (run.stderr || run.stdout?.slice(-512)));
console.log('Workers Free build checks passed.', { assets: files.length, uploadKiB: size });

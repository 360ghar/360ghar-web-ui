// Staging test only. Run a local build against a local fixture API. No browser,
// production requests, user data, or attempt to measure billed Cloudflare CPU.
import assert from 'node:assert/strict';
const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:8787');
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const fixture = process.argv[3] ?? '';
assert(/^(empty|[1-9]\d*)$/.test(fixture), 'Pass the local origin followed by empty or the expected property ID');
const get = (path) => fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
const xml = await (await get('/sitemap-localities.xml')).text();
const urls = [...xml.matchAll(/<loc>https:\/\/360ghar\.com([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.equal(urls.length, new Set(urls).size);
for (const intent of [true, false]) {
  const paths = urls.filter((p) => /\/(buy|rent)$/.test(p) === intent);
  assert(paths.length >= 120);
  const sample = Array.from({ length: 120 }, (_, i) => paths[Math.floor(i * paths.length / 120)]);
  assert.equal(new Set(sample).size, 120);
  for (const path of sample) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    if (intent) {
      const hrefs = [...html.matchAll(/<a\b[^>]*\bhref="((?:\/hi)?\/property\/\d+)"/g)].map((m) => m[1]);
      if (fixture === 'empty') assert.equal(hrefs.length, 0, path);
      else assert(hrefs.includes((path.startsWith('/hi/') ? '/hi' : '') + '/property/' + fixture), path + ' missing property ' + fixture);
    }
    const head = html.split('</head>')[0];
    assert.match(response.headers.get('cloudflare-cdn-cache-control') ?? '', /max-age=(3600|86400),/, path);
    assert(head.includes('rel="canonical" href="https://360ghar.com' + path + '"'), path);
    const en = path.replace(/^\/hi\//, '/');
    for (const lang of ['en', 'hi', 'x-default']) {
      const href = 'https://360ghar.com' + (lang === 'hi' ? '/hi' : '') + en;
      const links = [...head.matchAll(/<link\b[^>]*>/g)].map(([tag]) => tag)
        .filter((tag) => tag.includes('rel="alternate"') && tag.includes('hreflang="' + lang + '"'));
      assert.equal(links.length, 1, path + ' ' + lang);
      assert(links[0].includes('href="' + href + '"'), path + ' ' + lang);
    }
    assert(!head.includes('noindex'), path);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    assert(blocks.length, path);
    for (const block of blocks) JSON.parse(block[1]);
  }
  console.log(sample.length, intent ? 'intent pages passed' : 'overview pages passed');
}

// Staging test only. Run a local build against a local fixture API. No browser,
// production requests, user data, or attempt to measure billed Cloudflare CPU.
import assert from 'node:assert/strict';
const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:8787');
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const fixture = process.argv[3] ?? '';
assert(/^(empty|[1-9]\d*)$/.test(fixture), 'Pass the local origin followed by empty or the expected property ID');
const mode = process.argv[4] ?? '--enabled';
assert(['--enabled', '--disabled'].includes(mode), 'Pass --enabled (default) or --disabled');
const expectPilot = fixture === 'empty' && mode === '--enabled';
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

// The empty fixture must serve the build's amenity catalog, including its order.
// A cookie forces the ordinary renderer for a like-for-like markup comparison.
const content = (html) => html.replace(/<style[^>]*>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/g, '');
for (const prefix of ['', '/hi']) {
  for (const intent of ['buy', 'rent']) {
    const path = prefix + '/locality/sector-56-gurgaon/' + intent;
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-locality-render'), expectPilot ? 'pilot' : null);
    assert.equal(res.headers.get('x-robots-tag'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const html = await res.text();
    assert(!html.includes('locality-layout/'));
    if (fixture !== 'empty') assert(html.includes('href="' + prefix + '/property/' + fixture + '"'));
    const dynamic = await fetch(new URL(path, origin), { headers: { Cookie: 'local-test=true' }, signal: AbortSignal.timeout(15000) });
    assert.equal(dynamic.headers.get('x-locality-render'), null);
    assert.equal(res.headers.get('cloudflare-cdn-cache-control'), dynamic.headers.get('cloudflare-cdn-cache-control'));
    assert(content(html) === content(await dynamic.text()), path + ' changed server HTML');
    for (const query of ['?bedrooms_min=3', '?utm_source=fixture']) {
      const filtered = await get(path + query);
      assert.equal(filtered.status, 200);
      assert.equal(filtered.headers.get('x-locality-render'), null);
      await filtered.body?.cancel();
    }
    const asset = await get('/layout-data/' + (prefix ? 'hi' : 'en') + '/sector-56-gurgaon/' + intent + '.bin');
    assert.equal(asset.status, 404);
    assert.equal(asset.headers.get('x-robots-tag'), 'noindex');
    assert.equal(await asset.text(), '');
  }
}
const legacy = await get('/hi/locality/sector-56/buy?bhk=2');
assert.equal(legacy.status, 301);
assert.equal(new URL(legacy.headers.get('location'), origin).pathname, '/hi/locality/sector-56-gurgaon/buy');
assert.equal(new URL(legacy.headers.get('location'), origin).search, '?bhk=2');
const unknown = await get('/locality/this-place-is-missing-gurgaon/buy');
assert.equal(unknown.status, 404);
assert((await unknown.text()).split('</head>')[0].includes('noindex'));
console.log('Pilot and fallback HTML, private and filtered requests, redirects and 404s passed');

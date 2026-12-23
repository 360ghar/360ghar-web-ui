// Read only. Aggregate in memory and never print events, paths or identifiers.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pilotSlugs } from './locality-pilot.mjs';

const cohort = new Set(pilotSlugs(JSON.parse(readFileSync(new URL('../src/data/localities.json', import.meta.url), 'utf8'))));

function summarize(values) {
  values.sort((a, b) => a - b);
  const percentile = (p) => values[Math.ceil(values.length * p) - 1] ?? null;
  return { samples: values.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95), over10Ms: values.filter((n) => n > 10).length };
}

// Include SSR fallbacks in the cohort. Logs omit query strings and cannot
// establish which response path was taken. Use the response header for probes.
export function cpuByRoute(events) {
  const groups = { selected: [], otherIntents: [], overviews: [] };
  for (const { $workers: w } of events) {
    if (w?.scriptName !== '360ghar-web-ui' || !Number.isFinite(w.cpuTimeMs)) continue;
    const path = w.event?.request?.path ?? w.event?.path ?? '';
    const match = /^\/(?:hi\/)?locality\/([a-z0-9-]+)(?:\/(buy|rent))?$/.exec(path);
    if (!match) continue;
    const group = !match[2] ? 'overviews' : cohort.has(match[1]) ? 'selected' : 'otherIntents';
    groups[group].push(w.cpuTimeMs);
  }
  return Object.fromEntries(Object.entries(groups).map(([k, values]) => [k, summarize(values)]));
}

async function report() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!account || !token) throw new Error('Missing Cloudflare observability credentials');
  const to = Date.now() - 120000;
  const from = to - 3600000;
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/observability/telemetry/query`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queryId: '360ghar-locality-pilot', view: 'events', timeframe: { from, to }, limit: 1000,
      parameters: {
        filters: [{ key: '$workers.scriptName', type: 'string', operation: 'eq', value: '360ghar-web-ui' }],
        filterCombination: 'and', limit: 1000,
      },
    }),
  });
  const data = await response.json();
  const events = data.result?.events?.events;
  if (!response.ok || !data.success || !Array.isArray(events)) throw new Error('Worker telemetry unavailable');
  console.log(JSON.stringify({ from: new Date(from), to: new Date(to), events: events.length, ...cpuByRoute(events) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await report();

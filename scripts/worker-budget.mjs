// Read-only. No visitor identifiers, URLs, raw events or credentials in output.
import { pathToFileURL } from 'node:url';

export function assess(today, recent) {
  const requests = today.reduce((n, row) => n + row.sum.requests, 0);
  const buckets = new Map();
  for (const { dimensions, sum } of recent) {
    const time = Date.parse(dimensions.datetimeMinute);
    const bucket = new Date(time - time % 300000).toISOString();
    const row = buckets.get(bucket) ?? { requests: 0, failures: 0 };
    row.requests += sum.requests;
    if (dimensions.status === 'exceededResources') row.failures += sum.requests;
    buckets.set(bucket, row);
  }
  const spikes = [...buckets].filter(([, r]) => r.failures >= 10 || (r.requests >= 100 && r.failures / r.requests >= 0.005));
  return { requests, percent: requests / 1000, spikes, alert: requests >= 90000 || spikes.length > 0 };
}

const ratio = (n, d) => d ? Number((100 * n / d).toFixed(3)) : null;

export function traffic(rows) {
  let visitors = 0, status503 = 0, hits = 0;
  for (const { count, dimensions } of rows) {
    visitors += count;
    if (dimensions.edgeResponseStatus === 503) status503 += count;
    if (dimensions.cacheStatus === 'hit') hits += count;
  }
  return { visitors, status503, error503Percent: ratio(status503, visitors), cacheHitPercent: ratio(hits, visitors) };
}

export function workerHour(recent, cpu) {
  const requests = recent.reduce((sum, row) => sum + row.sum.requests, 0);
  const failed = recent.filter((row) => row.dimensions.status === 'exceededResources').reduce((sum, row) => sum + row.sum.requests, 0);
  const q = cpu[0]?.quantiles;
  return {
    requests, resourceFailures: failed, resourceFailurePercent: ratio(failed, requests),
    cpuMs: q ? { p50: q.cpuTimeP50 / 1000, p95: q.cpuTimeP95 / 1000, p99: q.cpuTimeP99 / 1000 } : null,
  };
}

const routes = ['properties', 'properties/cards', 'properties/locality-inventory', 'properties/landing-counts', 'amenities', 'content/manifest'];

async function check() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_ZONE_ID: zone, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!token || !account) throw new Error('Missing Cloudflare analytics credentials');
  const now = new Date();
  const end = new Date(Math.floor((now.getTime() - 120000) / 300000) * 300000);
  const start = new Date(end.getTime() - 3600000);
  const hour = `datetime_geq:"${start.toISOString()}",datetime_lt:"${end.toISOString()}"`;
  const worker = `scriptName:"360ghar-web-ui",${hour}`;
  const visitors = `clientRequestHTTPHost:"360ghar.com",requestSource:"eyeball",${hour}`;
  const fields = '{dimensions{cacheStatus edgeResponseStatus} count}';
  const zoneQuery = zone ? `zones(filter:{zoneTag:"${zone}"}){
    apex:httpRequestsAdaptiveGroups(limit:1000,filter:{${visitors}})${fields}
    places:httpRequestsAdaptiveGroups(limit:1000,filter:{${visitors},clientRequestPath_like:"%/locality/%"})${fields}
    origin:httpRequestsAdaptiveGroups(limit:20,filter:{${hour},clientRequestHTTPHost:"api.360ghar.com",requestSource:"edgeWorkerFetch",clientRequestPath_in:${JSON.stringify(routes.map((s) => '/api/v1/' + s))}}){dimensions{clientRequestPath} count}
  }` : '';
  const query = `{viewer{accounts(filter:{accountTag:"${account}"}){
    today:workersInvocationsAdaptive(limit:100,filter:{datetime_geq:"${now.toISOString().slice(0, 10)}T00:00:00Z"}){sum{requests}}
    recent:workersInvocationsAdaptive(limit:1000,filter:{${worker}}){dimensions{datetimeMinute status} sum{requests}}
    cpu:workersInvocationsAdaptive(limit:1,filter:{${worker}}){quantiles{cpuTimeP50 cpuTimeP95 cpuTimeP99}}
  }${zoneQuery}}}`;
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }), signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length || !result.data?.viewer?.accounts?.[0]) {
    throw new Error(result.errors?.[0]?.message ?? 'Analytics unavailable');
  }
  const { today, recent, cpu } = result.data.viewer.accounts[0];
  const report = assess(today, recent);
  const site = result.data.viewer.zones?.[0];
  if (zone && !site) throw new Error('Zone analytics unavailable');
  const workerStats = workerHour(recent, cpu);
  const edge = site && {
    apex: traffic(site.apex), localities: traffic(site.places),
    workerApiFetches: Object.fromEntries(routes.map((route) => [
      route, site.origin.find((r) => r.dimensions.clientRequestPath === '/api/v1/' + route)?.count ?? 0,
    ])),
  };
  console.log(JSON.stringify({ ...report, hour: { start, end, worker: workerStats, ...edge } }));
  if (workerStats.resourceFailurePercent >= 0.1 || edge?.apex.error503Percent >= 0.1 || edge?.localities.error503Percent >= 0.1) {
    console.warn('::warning::Hourly resource failures or visitor 503s reached 0.1%');
  }
  if (report.requests >= 70000) console.warn('::warning::Workers daily usage above 70%');
  if (report.alert) throw new Error('Workers daily usage above 90% or resource failures exceeded budget');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await check();

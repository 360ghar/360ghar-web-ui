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

async function check() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!token || !account) throw new Error('Missing Cloudflare analytics credentials');
  const now = new Date();
  const end = new Date(Math.floor((now.getTime() - 120000) / 300000) * 300000);
  const start = new Date(end.getTime() - 3600000);
  const query = `{viewer{accounts(filter:{accountTag:"${account}"}){
    today:workersInvocationsAdaptive(limit:100,filter:{datetime_geq:"${now.toISOString().slice(0, 10)}T00:00:00Z"}){sum{requests}}
    recent:workersInvocationsAdaptive(limit:1000,filter:{scriptName:"360ghar-web-ui",datetime_geq:"${start.toISOString()}",datetime_lt:"${end.toISOString()}"}){dimensions{datetimeMinute status} sum{requests}}
  }}}`;
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }), signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length || !result.data?.viewer?.accounts?.[0]) {
    throw new Error(result.errors?.[0]?.message ?? 'Analytics unavailable');
  }
  const { today, recent } = result.data.viewer.accounts[0];
  const report = assess(today, recent);
  console.log(JSON.stringify(report));
  if (report.requests >= 70000) console.warn('::warning::Workers daily usage above 70%');
  if (report.alert) throw new Error('Workers daily usage above 90% or resource failures exceeded budget');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await check();

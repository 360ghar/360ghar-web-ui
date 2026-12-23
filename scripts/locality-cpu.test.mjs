import { expect, it } from 'vitest';
import { cpuByRoute } from './locality-cpu.mjs';

it('reports bounded route groups including fallbacks and omits non-page events', () => {
  const row = (path, cpuTimeMs) => ({ $workers: { scriptName: '360ghar-web-ui', event: { path }, cpuTimeMs } });
  const base = '/locality/sector-56-gurgaon';
  expect(cpuByRoute([row('/hi' + base + '/rent', 2), row(base + '/buy', 11), row(base, 3), row('/properties', 20), row(base, null), {}]))
    .toEqual({
      selected: { samples: 2, p50Ms: 2, p95Ms: 11, over10Ms: 1 },
      otherIntents: { samples: 0, p50Ms: null, p95Ms: null, over10Ms: 0 },
      overviews: { samples: 1, p50Ms: 3, p95Ms: 3, over10Ms: 0 },
    });
});

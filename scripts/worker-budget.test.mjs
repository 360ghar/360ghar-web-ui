import { expect, it } from 'vitest';
import { assess, traffic, workerHour } from './worker-budget.mjs';

const row = (requests, status = 'success', minute = '00') =>
  ({ dimensions: { datetimeMinute: '2026-12-22T16:' + minute + ':00Z', status }, sum: { requests } });

it('keeps account quota separate from five-minute resource spikes', () => {
  expect(assess([row(70000), row(20000)], []).alert).toBe(true);
  expect(assess([row(31000)], [row(199), row(1, 'exceededResources', '04')]).alert).toBe(true);
  expect(assess([], [row(199), row(1, 'exceededResources', '05')]).alert).toBe(false);
  expect(assess([], [row(10, 'exceededResources')]).alert).toBe(true);
});

it('uses the full-hour quantiles in microseconds and keeps no-data windows distinct', () => {
  expect(workerHour([row(999), row(1, 'exceededResources')], [{ quantiles: { cpuTimeP50: 1250, cpuTimeP95: 6760, cpuTimeP99: 10200 } }]))
    .toEqual({ requests: 1000, resourceFailures: 1, resourceFailurePercent: 0.1, cpuMs: { p50: 1.25, p95: 6.76, p99: 10.2 } });
  expect(workerHour([], []).cpuMs).toBeNull();
  expect(traffic([]).error503Percent).toBeNull();
});

it('keeps visitor failures and cache hits separate', () => {
  expect(traffic([
    { count: 50, dimensions: { cacheStatus: 'hit', edgeResponseStatus: 200 } },
    { count: 49, dimensions: { cacheStatus: 'miss', edgeResponseStatus: 200 } },
    { count: 1, dimensions: { cacheStatus: 'miss', edgeResponseStatus: 503 } },
  ])).toEqual({ visitors: 100, status503: 1, cacheHitPercent: 50, error503Percent: 1 });
});

import { expect, it } from 'vitest';
import { assess } from './worker-budget.mjs';

const row = (requests, status = 'success', minute = '00') =>
  ({ dimensions: { datetimeMinute: '2026-12-22T16:' + minute + ':00Z', status }, sum: { requests } });

it('keeps account quota separate from five-minute resource spikes', () => {
  expect(assess([row(70000), row(20000)], []).alert).toBe(true);
  expect(assess([row(31000)], [row(199), row(1, 'exceededResources', '04')]).alert).toBe(true);
  expect(assess([], [row(199), row(1, 'exceededResources', '05')]).alert).toBe(false);
  expect(assess([], [row(10, 'exceededResources')]).alert).toBe(true);
});

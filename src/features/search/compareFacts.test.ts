import { describe, expect, it } from 'vitest';
import { bestIndices } from './compareFacts';

describe('comparison highlights', () => {
  it('recognises an age of zero and tied maximums', () => {
    expect([...bestIndices([2, 0, null, 3], 'min')]).toEqual([1]);
    expect([...bestIndices([1, 2, 0, 2], 'max')]).toEqual([1, 3]);
  });
  it('never awards a winner by default or treats missing prices as free', () => {
    expect(bestIndices([null, 200, undefined, 200], 'min').size).toBe(0);
    expect(bestIndices([0, 200], 'min', true).size).toBe(0);
    expect([...bestIndices([0, 200, 300, -1], 'min', true)]).toEqual([1]);
  });
});

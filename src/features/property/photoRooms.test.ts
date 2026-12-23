import { describe, expect, it } from 'vitest';
import { photoRooms } from './photos';

describe('room navigation in the property gallery and floor plan', () => {
  it('uses walkthrough order and the first index of each room, including a separate cover image', () => {
    expect(photoRooms([{ group: 'exterior' }, { group: 'room' }, { group: 'hall' }, { group: 'exterior' }], 'en')).toEqual([
      { group: 'hall', first: 2, count: 1, label: 'Living and dining' },
      { group: 'room', first: 1, count: 1, label: 'Bedrooms' },
      { group: 'exterior', first: 0, count: 2, label: 'Outside' },
    ]);
  });

  it('keeps a localized catch-all group and skips missing groups without losing indices', () => {
    expect(photoRooms([{}, { group: 'others' }, { group: 'kitchen' }], 'hi')).toEqual([
      { group: 'kitchen', first: 2, count: 1, label: 'रसोई' },
      { group: 'others', first: 1, count: 1, label: 'और' },
    ]);
    expect(photoRooms([], 'en')).toEqual([]);
  });
});

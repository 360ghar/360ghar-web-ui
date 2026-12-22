import type { AstroGlobal } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTourUrl } from '@/features/tours-app/links';
import { loadTour } from './loadTour';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({
  api: { GET: get },
  attempt: (request: Promise<unknown>) => request,
}));

function context(id: string) {
  return {
    params: { id },
    url: new URL('https://360ghar.com/property/182/virtual-tour'),
    response: { headers: new Headers(), status: 200 },
  } as unknown as AstroGlobal;
}

describe('virtual tour listing routes', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it.each([182, 1000000000, 2147483669, Number.MAX_SAFE_INTEGER])('opens the same property as the capture link for %s', async (id) => {
    const path = new URL(createTourUrl(id)).pathname;
    get.mockResolvedValue({ data: { id, tour_id: 'tour-A', virtual_tour_url: null } });
    const result = await loadTour(context(path.split('/').at(-1)!));
    expect(get).toHaveBeenCalledWith('/api/v1/properties/{property_id}', { params: { path: { property_id: id } } });
    expect(result.id).toBe(id);
    expect(result.p?.virtual_tour_url).toBe('https://tours.360ghar.com/embed/tour-A');
  });

  it.each(['', 'new', '0', ' 1', '-1', '1e4', '2.5', '12/3', '9007199254740992', '9007199254740993'])(
    'does not request a different property for invalid or imprecise id %j',
    async (id) => {
      const result = await loadTour(context(id));
      expect(result.p).toBeNull();
      expect(get).not.toHaveBeenCalled();
    },
  );
});

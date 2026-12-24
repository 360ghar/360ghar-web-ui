import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { expect, it, vi } from 'vitest';

vi.mock('@/features/localities/live', () => ({ liveHomes: async () => [], listedPlaces: () => [], newestFirst: () => 0 }));

// Loaded by name: tsc has no types for an .astro import.
const { default: CityPage } = await vi.importActual<{ default: AstroComponentFactory }>('@/pages/[city].astro');

it('answers 404 for a city we do not cover, also when every object inherits the word', async () => {
  const container = await AstroContainer.create();
  for (const city of ['mumbai', 'constructor', 'valueof', '__proto__']) {
    const page = await container.renderToResponse(CityPage, { params: { city }, locals: { locale: 'en' } as App.Locals, request: new Request(`https://360ghar.com/${city}`) });
    expect(page.status, city).toBe(404);
  }
});

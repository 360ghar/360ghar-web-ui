import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import { getContainerRenderer } from '@astrojs/react';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { loadRenderers } from 'astro:container';
import { expect, it, vi } from 'vitest';

// Loaded by name: tsc has no types for an .astro import.
const { default: PropertyPage } = await vi.importActual<{ default: AstroComponentFactory }>('./PropertyPage.astro');

const HOME = { id: 1, title: 'A home', purpose: 'rent', property_type: 'apartment', monthly_rent: 20000, is_available: true, city: 'Gurugram', locality: 'Sector 84' };
const PHOTOS = [{ id: 1, image_url: 'https://res.cloudinary.com/x/a.webp', display_order: 0 }];
const PLAN = 'https://res.cloudinary.com/x/plan.webp';

it('the note under the contact panel names only the pictures the home has', async () => {
  const container = await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) });
  for (const [home, note] of [
    [{}, null],
    [{ images: PHOTOS }, 'See the photos before you visit.'],
    [{ floor_plan_url: PLAN }, 'See the floor plan before you visit.'],
    [{ images: PHOTOS, floor_plan_url: PLAN }, 'See the photos and floor plan before you visit.'],
  ] as const) {
    const html = await container.renderToString(PropertyPage, { props: { property: { ...HOME, ...home }, similar: [], locale: 'en' }, locals: { locale: 'en' } as App.Locals });
    expect(/See the [a-z ]* before you visit\./.exec(html)?.[0] ?? null).toBe(note);
  }
}, 30_000);

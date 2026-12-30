import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const file = (name: string) => readFileSync(new URL(`../../../public/blueprint3d/${name}`, import.meta.url), 'utf8');

it('loads the floor planner thumbnails when their panel opens, not with the page', () => {
  const images = `${file('index.html')}${file('js/items.js')}`.match(/<img\b[^>]*/g) ?? [];
  const thumbnails = images.filter((tag) => /thumbnails|item\.image|src="' \+/.test(tag));
  expect(thumbnails).toHaveLength(5);
  for (const tag of thumbnails) expect(tag).toContain('loading="lazy"');
});

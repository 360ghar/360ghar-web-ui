import { expect, it } from 'vitest';
import { ALL_LOCALITIES, localitySlug, resolveLocality } from './data';
import { resolveIntent } from './intentIndex';

it('matches the overview for every canonical, bare, legacy and mixed-case URL', () => {
  for (const place of ALL_LOCALITIES) {
    for (const key of [localitySlug(place), place.slug, place.slug + '-gurgaon', localitySlug(place).toUpperCase()]) {
      const expected = resolveLocality(key);
      const actual = resolveIntent(key);
      if (!expected) expect(actual).toBeNull();
      else {
        const { name, slug, city, entityType } = expected.locality;
        expect(actual).toEqual({ redirect: expected.redirect, locality: { name, slug, city, entityType } });
      }
    }
  }
  for (const key of ['constructor', '__proto__', 'not-a-place']) expect(resolveIntent(key)).toBeNull();
});

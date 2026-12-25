/** Property tests for the search filters: whatever a URL holds, the page gets a valid search. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FURNISHING_LEVELS, GENDER_PREFERENCES, PROPERTY_TYPES, SHARING_TYPES } from '@/lib/api/enums';
import { BUDGETS, isSharedHousing, legacySearchRedirect, parseFilters, toApiQuery, toSearchParams, withArea, withPropertyTypes, withPurpose } from './filters';

/** Long text with an emoji near the cut points (120 and 200 characters). */
const longText = fc
  .tuple(fc.oneof(fc.integer({ min: 0, max: 8 }), fc.integer({ min: 116, max: 122 }), fc.integer({ min: 196, max: 202 })), fc.array(fc.constantFrom('a', ' ', '&', 'क', '😀', '%', '+'), { maxLength: 8 }))
  .map(([n, tail]) => 'a'.repeat(n) + tail.join(''));
const value = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: -5, max: 2_000 }).map(String) },
  fc.double({ noNaN: true }).map(String),
  longText,
  fc.constantFrom('buy', 'rent', 'pg', 'sale', 'short_stay', 'flat', 'commercial', 'pg,flat', 'true', 'newest', 'distance', 'price_asc', '1,00,000', '2026-02-29', '2026-12-24', '2026-12-30', 'constructor', '__proto__', ...Object.keys(BUDGETS), ...PROPERTY_TYPES, ...FURNISHING_LEVELS),
);
const key = fc.constantFrom(
  'purpose', 'intent', 'property_type', 'type', 'q', 'search', 'lat', 'latitude', 'lng', 'longitude', 'radius', 'place', 'city', 'locality', 'pincode', 'price_min', 'min_price', 'price_max', 'bedrooms_min', 'bedrooms',
  'bedrooms_max', 'bathrooms_min', 'bathrooms_max', 'area_min', 'area_max', 'bhk', 'budget', 'furnishing', 'amenities', 'amenity', 'features', 'parking_spaces_min', 'floor_number_min', 'floor_number_max', 'age_max',
  'has_lift', 'gender_preference', 'sharing_type', 'move_in', 'available_from', 'check_in', 'check_out', 'guests', 'sort_by', 'sort', 'page', 'utm_source',
);
/** Real values of the filters a form shows only for some types or purposes. Random pairs almost never hit them. */
const conditional = fc.oneof(
  fc.tuple(fc.constant('sharing_type'), fc.constantFrom<string>(...SHARING_TYPES)),
  fc.tuple(fc.constant('gender_preference'), fc.constantFrom<string>(...GENDER_PREFERENCES)),
  fc.constantFrom<[string, string]>(['purpose', 'short_stay'], ['property_type', 'pg'], ['property_type', 'flatmate'], ['check_in', '2026-12-24'], ['check_out', '2026-12-30'], ['guests', '2']),
);
const params = fc.array(fc.oneof({ weight: 3, arbitrary: fc.tuple(key, value) }, conditional), { maxLength: 14 }).map((p) => new URLSearchParams(p));

describe('search filters', () => {
  it('survive the trip to the address bar and back', () => {
    return fc.assert(
      fc.property(params, (sp) => {
        const f = parseFilters(sp);
        expect(parseFilters(toSearchParams(f))).toEqual(f);
      }),
      { numRuns: 500 },
    );
  });

  it('always make an API address: no half character breaks the request', () => {
    return fc.assert(
      fc.property(params, longText, (sp, typed) => {
        for (const f of [parseFilters(sp), withArea(parseFilters(sp), typed)])
          for (const v of Object.values(toApiQuery(f)).flat()) expect(() => encodeURIComponent(String(v))).not.toThrow();
      }),
      { numRuns: 500 },
    );
  });

  it('move an old address to its new one in a single step, and keep campaign labels', () => {
    return fc.assert(
      fc.property(params, (sp) => {
        const to = legacySearchRedirect(sp, parseFilters(sp));
        if (to === null) return;
        const next = new URLSearchParams(to);
        expect(legacySearchRedirect(next, parseFilters(next))).toBeNull();
        expect(next.getAll('utm_source')).toEqual(sp.getAll('utm_source'));
      }),
      { numRuns: 500 },
    );
  });

  it('keep no filter the form hides after a change of purpose or type', () => {
    return fc.assert(
      fc.property(params, fc.constantFrom('buy' as const, 'rent' as const, 'short_stay' as const, undefined), fc.subarray([...PROPERTY_TYPES]), (sp, purpose, types) => {
        const f = parseFilters(sp);
        const g = withPurpose(f, purpose);
        expect(g.purpose).toBe(purpose);
        if (purpose !== f.purpose) {
          expect(g.price_min ?? g.price_max).toBeUndefined();
          if (purpose !== 'short_stay') expect(g.check_in ?? g.check_out ?? g.guests).toBeUndefined();
        }
        const h = withPropertyTypes(f, types);
        if (!isSharedHousing(types)) expect(h.sharing_type ?? h.gender_preference).toBeUndefined();
      }),
    );
  });
});

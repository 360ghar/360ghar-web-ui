import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildChips } from './filterChips';
import { emptyFilters, parseFilters, splitLandingFilters, toSearchParams } from './filters';
import { mapStatus } from './PaperMap';
import SearchResults from './SearchResults';
import { PlacesInput, suggestionPlacement } from './PlacesInput';

describe('landing filters', () => {
  it('retains the path amenity but allows extra URL and form choices to be removed individually', () => {
    const initial = parseFilters(new URLSearchParams('purpose=buy&amenities=Gym&amenities=Pool'));
    const current = { ...initial, amenities: [...initial.amenities, 'Parking'] };
    const locked = { purpose: true, amenities: true } as const;
    const { editable, apply, lockedChanged } = splitLandingFilters(current, initial, locked);
    expect(lockedChanged).toBe(false);
    expect(toSearchParams(editable).toString()).toBe('amenities=Pool&amenities=Parking');
    const chips = buildChips(editable, 'en', []);
    expect(chips.map((chip) => chip.label)).toEqual(['Pool', 'Parking']);
    expect(apply(chips[0]!.remove(editable))).toMatchObject({ purpose: 'buy', amenities: ['Gym', 'Parking'] });
    expect(apply(emptyFilters())).toMatchObject({ purpose: 'buy', amenities: ['Gym'] });
    expect(splitLandingFilters(editable, initial, locked).lockedChanged).toBe(true);
  });

  it('keeps the fixed upper bound when removing an editable lower bound', () => {
    const f = parseFilters(new URLSearchParams('price_min=5000&price_max=15000'));
    const { editable, apply } = splitLandingFilters(f, f, { price_max: true });
    const chip = buildChips(editable, 'en', [])[0]!;
    expect(toSearchParams(apply(chip.remove(editable))).toString()).toBe('price_max=15000');
  });

  it('uses the Hindi rental and short-stay labels', () => {
    expect(buildChips({ ...emptyFilters(), purpose: 'rent' }, 'hi', [])[0]?.label).toBe('किराए पर');
    expect(buildChips({ ...emptyFilters(), purpose: 'short_stay' }, 'hi', [])[0]?.label).toBe('छोटा प्रवास');
  });
});

describe('place suggestions', () => {
  it('limits a popup to the available visual viewport on either side of the field', () => {
    expect(suggestionPlacement({ top: 72, bottom: 116 }, 0, 164)).toEqual({ above: false, maxHeight: 36 });
    expect(suggestionPlacement({ top: 160, bottom: 204 }, 110, 110)).toEqual({ above: true, maxHeight: 38 });
    expect(suggestionPlacement({ top: 65, bottom: 109 }, 0, 110).maxHeight).toBe(0);
  });

  it('renders a closed combobox without a browser', () => {
    const html = renderToStaticMarkup(<PlacesInput name="q" label="Where" placeholder="Search" onPlace={() => {}} />);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="listbox"');
  });
});

it('only claims partial map coverage when a marker can actually be displayed', () => {
  expect(mapStatus('en', 'error', 0, 0)).toBe('No homes to map.');
  expect(mapStatus('en', 'error', 3, 0)).toBe('None of these homes has a map location.');
  expect(mapStatus('en', 'error', 3, 1)).toContain('Showing homes from the list');
  expect(mapStatus('hi', 'error', 2, 0)).toBe('इनमें से किसी घर की मैप लोकेशन नहीं है।');
});

describe('empty property results', () => {
  const initialPage = { items: [], total: 0, has_more: false, next_cursor: null, limit: 12 };

  for (const locale of ['en', 'hi'] as const) {
    it(`avoids a self-link with no inventory but preserves recovery options for filtered results (${locale})`, () => {
      const href = locale === 'hi' ? '/hi/properties' : '/properties';
      const render = (query: string) => renderToStaticMarkup(
        <SearchResults locale={locale} initialFilters={parseFilters(new URLSearchParams(query))} initialPage={initialPage} amenities={[]} />,
      );
      for (const query of ['', 'sort_by=newest', 'sort_by=price_high']) {
        expect(render(query)).not.toContain(`href="${href}"`);
      }
      for (const query of ['purpose=rent', 'q=park', 'bedrooms_min=2', 'price_max=10000']) {
        expect(render(query)).toContain(`href="${href}"`);
      }
    });
  }
});

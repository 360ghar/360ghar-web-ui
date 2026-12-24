import { describe, expect, it } from 'vitest';
import { buildChips } from './filterChips';
import { parseFilters, toApiQuery, toSearchParams, withArea, withPropertyTypes, withPurpose } from './filters';

const parse = (s: string) => parseFilters(new URLSearchParams(s));

describe('applied filters', () => {
  it('shows grouped ranges, maximums without minimums and all advanced fields', () => {
    const f = parse(
      'area_min=0&area_max=800&bedrooms_max=2&bathrooms_max=1&floor_number_min=0&floor_number_max=2&age_max=10&parking_spaces_min=1&features=garden&pincode=122002&move_in=immediate&available_from=2027-01-01',
    );
    const chips = buildChips(f, 'en', []);
    expect(chips).toHaveLength(10);
    expect(chips.map((c) => c.label)).toEqual(expect.arrayContaining(['0–800 sq ft', '≤ 2 BHK', 'Bathrooms ≤ 1', 'Floor 0–2']));
    expect(toSearchParams(chips.reduce((current, chip) => chip.remove(current), f)).size).toBe(0);
  });

  it('localizes the labels and deduplicates repeated furnishing values', () => {
    const f = parse('property_type=builder_floor&furnishing=furnished&furnishing=furnished&move_in=immediate');
    expect(buildChips(f, 'hi', []).map((c) => c.label)).toEqual(['बिल्डर फ़्लोर', 'फ़र्निश्ड', 'शिफ़्ट होना · अभी']);
  });

  it('keeps room settings until the last shared housing type is removed', () => {
    const f = parse('type=pg&type=flatmate&gender_preference=female&sharing_type=private_room');
    const next = withPropertyTypes(f, ['flatmate']);
    expect(next.sharing_type).toBe('private_room');
    expect(toSearchParams(withPropertyTypes(next, ['apartment'])).toString()).toBe('property_type=apartment');
  });

  it('drops stay dates and guests only when leaving short stays', () => {
    const f = parse('purpose=short_stay&check_in=2027-01-01&check_out=2027-01-02&guests=2&price_max=4000');
    expect(withPurpose(f, 'short_stay')).toEqual(f);
    expect(toSearchParams(withPurpose(f, 'buy')).toString()).toBe('purpose=buy');
    const dates = buildChips(f, 'en', []).find((c) => c.id === 'dates')!;
    expect(toSearchParams(dates.remove(f)).toString()).toBe('purpose=short_stay&price_max=4000&guests=2');
  });

  it('shows stay dates as applied only when the search sends them', () => {
    const stay = (check_in?: string, check_out?: string) => {
      const f = { ...parse('purpose=short_stay'), check_in, check_out };
      return { label: buildChips(f, 'en', []).find((c) => c.id === 'dates')?.label, sent: toApiQuery(f).check_in !== undefined };
    };
    expect(stay('2026-11-01', '2026-11-03')).toEqual({ label: '2026-11-01 – 2026-11-03', sent: true });
    expect(stay('2026-11-01')).toEqual({ label: 'Incomplete dates · 2026-11-01', sent: false });
    // The form can hold a check-out that is not after the check-in: typed, or left when the check-in moves.
    expect(stay('2026-11-03', '2026-11-01')).toEqual({ label: 'Incomplete dates · 2026-11-03 – 2026-11-01', sent: false });
    expect(stay('2026-11-01', '2026-11-01')).toEqual({ label: 'Incomplete dates · 2026-11-01 – 2026-11-01', sent: false });
  });

  it('drops dependent sorts and keeps unrelated ones', () => {
    const f = parse('lat=28&lng=77&sort_by=price_low');
    expect(buildChips(f, 'en', [])[0]!.remove(f).sort_by).toBe('price_low');
    expect(withArea({ ...f, sort_by: 'distance' }, 'Sector 42', 'locality')).toEqual(parse('locality=Sector+42'));
    const keyword = parse('q=abc&sort_by=relevance');
    expect(buildChips(keyword, 'en', [])[0]!.remove(keyword)).toEqual(parse(''));
  });
});

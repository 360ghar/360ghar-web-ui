import { compactPrice, formatNum, typeLabel } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';
import { FILTER_COPY, PURPOSE_LABEL } from './filterCopy';
import { hasStay, withPropertyTypes, withPurpose, type Filters } from './filters';
import type { AmenityOption } from './listingItem';

type Chip = { id: string; label: string; remove: (f: Filters) => Filters };

function range(min: number | undefined, max: number | undefined, fmt: (n: number) => string) {
  if (min === undefined) return max === undefined ? '' : `≤ ${fmt(max)}`;
  if (max === undefined) return `${fmt(min)}+`;
  return min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`;
}

/** One chip per removable choice. The caller excludes fixed landing-page facets. */
export function buildChips(f: Filters, locale: Locale, amenities: AmenityOption[]): Chip[] {
  const hi = locale === 'hi';
  const t = FILTER_COPY[locale];
  const out: Chip[] = [];
  const add = (id: string, label: string, remove: Chip['remove']) => out.push({ id, label, remove });
  const drop = (...fields: (keyof Filters)[]) => (current: Filters) => {
    const next = { ...current };
    for (const key of fields) delete next[key];
    if (next.sort_by === 'distance' && next.lat === undefined) delete next.sort_by;
    if (next.sort_by === 'relevance' && !next.q) delete next.sort_by;
    return next;
  };

  if (f.purpose) add('purpose', PURPOSE_LABEL[locale][f.purpose], (x) => withPurpose(x, undefined));
  for (const pt of f.property_type) {
    add(`type-${pt}`, typeLabel(pt, locale), (x) => withPropertyTypes(x, x.property_type.filter((y) => y !== pt)));
  }
  const num = (n: number) => formatNum(n, locale);
  const bedrooms = range(f.bedrooms_min, f.bedrooms_max, num);
  const bathrooms = range(f.bathrooms_min, f.bathrooms_max, num);
  const area = range(f.area_min, f.area_max, num);
  const floors = range(f.floor_number_min, f.floor_number_max, num);
  const price = range(f.price_min, f.price_max, (n) => compactPrice(n, locale));
  if (bedrooms) add('bhk', `${bedrooms} BHK`, drop('bedrooms_min', 'bedrooms_max'));
  if (price) add('price', price, drop('price_min', 'price_max'));
  if (f.lat !== undefined) {
    const label = f.place ?? (hi ? 'चुनी हुई जगह' : 'Selected location');
    add('place', `${label} · ${f.radius ?? 10} ${hi ? 'किमी' : 'km'}`, drop('lat', 'lng', 'radius', 'place'));
  }
  if (f.q) add('q', `“${f.q}”`, drop('q'));
  for (const field of ['locality', 'city', 'pincode'] as const) {
    if (f[field]) add(field, f[field], drop(field));
  }
  for (const fu of f.furnishing) {
    add(`furnishing-${fu}`, t[fu], (x) => ({ ...x, furnishing: x.furnishing.filter((y) => y !== fu) }));
  }
  for (const field of ['amenities', 'features'] as const) {
    for (const value of f[field]) {
      const name = field === 'amenities' ? amenities.find((x) => x.title.toLowerCase() === value.toLowerCase())?.title : undefined;
      add(`${field}-${value}`, name ?? value, (x) => ({ ...x, [field]: x[field].filter((y) => y !== value) }));
    }
  }
  if (bathrooms) add('baths', `${t.baths} ${bathrooms}`, drop('bathrooms_min', 'bathrooms_max'));
  if (area) add('area', `${area} ${hi ? 'वर्ग फ़ुट' : 'sq ft'}`, drop('area_min', 'area_max'));
  if (floors) add('floor', `${hi ? 'फ़्लोर' : 'Floor'} ${floors}`, drop('floor_number_min', 'floor_number_max'));
  if (f.parking_spaces_min !== undefined) add('parking', `${hi ? 'पार्किंग' : 'Parking'} ${f.parking_spaces_min}+`, drop('parking_spaces_min'));
  if (f.age_max !== undefined) add('age', `${hi ? 'उम्र' : 'Age'} ≤ ${f.age_max} ${hi ? 'साल' : 'yr'}`, drop('age_max'));
  if (f.has_lift) add('lift', t.lift, drop('has_lift'));
  if (f.gender_preference) add('gender', f.gender_preference === 'any' ? t.genderAny : t[f.gender_preference], drop('gender_preference'));
  if (f.sharing_type) add('room', t[f.sharing_type], drop('sharing_type'));
  if (f.move_in) add('move', `${t.moveIn} · ${t[f.move_in]}`, drop('move_in'));
  if (f.available_from) add('available', `${hi ? 'उपलब्ध' : 'Available from'} ${f.available_from}`, drop('available_from'));
  if (f.check_in || f.check_out) {
    const dates = [f.check_in, f.check_out].filter(Boolean).join(' – ');
    // The search leaves out dates that are not a stay, so the chip must not show them as applied.
    add('dates', hasStay(f) ? dates : `${hi ? 'तारीख अधूरी' : 'Incomplete dates'} · ${dates}`, drop('check_in', 'check_out'));
  }
  if (f.guests !== undefined) add('guests', `${t.guests} · ${f.guests}`, drop('guests'));
  return out;
}

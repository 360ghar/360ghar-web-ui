import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cardPhotos, PropertyCardView } from '@/features/property/PropertyCardView';
import { partial } from '@/lib/api/testing';
import type { Amenity, Property, PropertyCard, PropertyImage } from '@/lib/api/types';
import { toAmenityOption, toListingItem } from './listingItem';

const img = (image_url: string, image_category: NonNullable<PropertyImage['image_category']>, display_order: number): PropertyImage => ({
  image_url,
  image_category,
  display_order,
  is_main_image: false,
  id: display_order,
  property_id: 1,
  caption: 'Room',
});

const home = partial<Property>({
  id: 182,
  title: '3BHK builder floor in Palam Vihar',
  description: 'A long text the card never shows.',
  property_type: 'builder_floor',
  purpose: 'buy',
  base_price: 18_648_000,
  monthly_rent: null,
  daily_rate: null,
  price_per_sqft: 10_080,
  bedrooms: 3,
  bathrooms: 3,
  area_sqft: 1850,
  furnishing_level: 'semi_furnished',
  locality: 'Palam Vihar',
  sub_locality: 'Block C',
  city: 'Gurugram',
  latitude: 28.5112,
  longitude: 77.0469,
  distance_km: null,
  main_image_url: 'main.jpg',
  virtual_tour_url: null,
  liked: true,
  owner_name: 'Not for the page',
  images: [
    img('main.jpg', 'exterior', 1),
    img('bath.jpg', 'bathroom', 2),
    img('dining.jpg', 'hall', 4),
    img('living.jpg', 'hall', 3),
    img('bed2.jpg', 'room', 6),
    img('bed1.jpg', 'room', 5),
    img('door.jpg', 'entrance', 7),
    img('tour.jpg', 'others', 8),
  ],
});

describe('listing item for the results island', () => {
  const item = toListingItem(home);

  it('keeps only the strip photos, with their url and room, and the same strip as the full home', () => {
    expect(item.images).toEqual([
      { image_url: 'living.jpg', image_category: 'hall' },
      { image_url: 'bed1.jpg', image_category: 'room' },
      { image_url: 'dining.jpg', image_category: 'hall' },
    ]);
    expect(cardPhotos(item)).toEqual(cardPhotos(home));
  });

  it('keeps the photo count of the full home and the fields the card, map and buttons read', () => {
    expect(item.photo_count).toBe(8);
    expect(item).toMatchObject({ id: 182, purpose: 'buy', base_price: 18_648_000, area_sqft: 1850, latitude: 28.5112, longitude: 77.0469, liked: true, furnishing_level: 'semi_furnished' });
    expect(item).not.toHaveProperty('description');
    expect(item).not.toHaveProperty('owner_name');
  });

  it.each([
    ['a public linked tour', null, 'tour-A', true],
    ['an HTTPS tour', ' https://example.org/tour ', null, true],
    ['an unusable URL with a valid fallback', 'http://example.org/tour', 'tour-A', true],
    ['an unusable URL alone', 'http://example.org/tour', null, false],
    ['an unsafe URL', 'javascript:alert(1)', null, false],
    ['an invalid tour ID', null, '../private', false],
    ['a listing with only a stale cover', null, null, false],
  ] as const)('matches the gallery badge for %s on initial and subsequent pages', (_, virtual_tour_url, tour_id, visible) => {
    const full = { ...home, virtual_tour_url, tour_id, tour_cover_pano_url: 'https://example.org/stale-cover.jpg' };
    const compact = toListingItem(full);
    for (const property of [compact, full]) {
      const card = renderToStaticMarkup(createElement(PropertyCardView, { property }));
      expect(card.includes('360° tour')).toBe(visible);
      expect(card).not.toContain('example.org');
      expect(card).not.toContain('tour-A');
    }
    // Astro serializes the compact page into public island props. Cards only need a badge.
    for (const key of ['tour_id', 'virtual_tour_url', 'tour_cover_pano_url', 'owner_name']) {
      expect(compact).not.toHaveProperty(key);
    }
  });

  it('matches linked-only full listings to the ID-free /properties/cards response', () => {
    const id = '5ddd107a-6b92-4937-ac61-e1250b833564';
    const card = partial<PropertyCard>({
      id: home.id,
      title: home.title,
      virtual_tour_url: `https://tours.360ghar.com/embed/${id}`,
    });
    expect(card).not.toHaveProperty('tour_id');
    const first = toListingItem(card);
    const full = { ...home, tour_id: id, virtual_tour_url: null };
    const later = toListingItem(full);
    expect(first.hasTour).toBe(true);
    expect(first.hasTour).toBe(later.hasTour);
    expect(JSON.stringify(first)).not.toContain(id);
    expect(toListingItem({ ...card, virtual_tour_url: null }).hasTour).toBe(false);
  });

  it('works for a home with no photos', () => {
    const bare = toListingItem({ ...home, main_image_url: null, images: null } as Property);
    expect(bare.images).toEqual([]);
    expect(bare.photo_count).toBe(0);
  });

  it('cuts an amenity to its id and name', () => {
    expect(toAmenityOption({ id: 4, title: 'Lift', icon: 'lift', category: 'building', is_active: true } as Amenity)).toEqual({ id: 4, title: 'Lift' });
  });
});

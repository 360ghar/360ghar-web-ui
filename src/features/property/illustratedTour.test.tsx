import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Gallery from './Gallery';
import { illustratedTourId } from './illustratedTour';

const images = 'https://res.cloudinary.com/ddbhzlzy1/image/upload';
const air = '360ghar/360ghar/seed/hc_properties/00142-godrej-air-sector-85-2bhk-apartment';
const escala = '360ghar/360ghar/seed/hc_properties/00123-m3m-escala-sector-67-3bhk-apartment';
const listings = [
  {
    id: 114,
    title: 'Godrej Air — 2BHK Apartment in Sector 85',
    locality: 'Sector 85',
    bedrooms: 2,
    area_sqft: 1135,
    floor_plan_url: `${images}/v1782286211/${air}/floor_plan.jpg`,
    main_image_url: `${images}/v1782286211/${air}/listing_images/living_room.jpg`,
  },
  {
    id: 96,
    title: 'M3M Escala — 3BHK Apartment in Sector 67',
    locality: 'Sector 67',
    bedrooms: 3,
    area_sqft: 1685,
    floor_plan_url: `${images}/v1782286209/${escala}/floor_plan.jpg`,
    main_image_url: `${images}/v1782286207/${escala}/listing_images/living_room.jpg`,
  },
].map((listing) => ({ ...listing, status: 'available' as const, is_available: true, city: 'Gurugram' }));

describe.each(listings)('illustrated tour of listing $id', (listing) => {
  it.each([
    ['en', 'Illustrated 360° tour'],
    ['hi', 'फ़्लोर प्लान से बना 360° टूर'],
  ] as const)('links from the %s gallery without embedding a managed tour', (locale, label) => {
    const id = illustratedTourId(listing);
    expect(id).toBe(listing.id);
    const media = { photos: [{ url: listing.main_image_url }], plan: listing.floor_plan_url, illustratedTourId: id };
    const html = renderToStaticMarkup(<Gallery media={media} title={listing.title} locale={locale} />);
    expect(html).toContain(`href="https://tours.360ghar.com/showcase/${listing.id}"`);
    expect(html).toContain(label);
    expect(html).not.toMatch(/<iframe|pg-shot is-tour/);
    const managed = renderToStaticMarkup(<Gallery media={{ ...media, tour: 'https://kuula.co/share/test' }} title={listing.title} locale={locale} />);
    expect(managed).not.toContain('/showcase/');
    expect(managed).toContain('pg-shot is-tour');
  });

  it('keeps the illustration if neither source provides a playable tour', () => {
    expect(illustratedTourId({ ...listing, tour_id: 'bad/route', virtual_tour_url: 'http://example.com/' })).toBe(listing.id);
  });

  it('hides the illustration for unavailable, changed or already toured listings', () => {
    for (const changes of [
      { status: 'sold' },
      { is_available: false },
      { id: 135 },
      { title: 'Another listing' },
      { city: 'Delhi' },
      { locality: 'Sector 45' },
      { bedrooms: 4 },
      { area_sqft: 1200 },
      { main_image_url: null },
      { floor_plan_url: null },
      { floor_plan_url: 'https://example.org/revised.jpg' },
      { tour_id: 'managed-id' },
      { virtual_tour_url: 'https://kuula.co/share/test' },
    ] as const) {
      expect(illustratedTourId({ ...listing, ...changes })).toBeNull();
    }
  });
});

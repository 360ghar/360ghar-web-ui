import type { PropertyDetail } from '@/lib/api/types';
import { listingTourUrl } from './tourFrame';

// The Tours showcase uses these exact public plans. Keep these renderings
// separate from the owner's tour, including the listing badge and JSON-LD.
const illustrations = [
  {
    id: 114,
    title: 'Godrej Air — 2BHK Apartment in Sector 85',
    locality: 'Sector 85',
    bedrooms: 2,
    area: 1135,
    plan: 'https://res.cloudinary.com/ddbhzlzy1/image/upload/v1782286211/360ghar/360ghar/seed/hc_properties/00142-godrej-air-sector-85-2bhk-apartment/floor_plan.jpg',
    image: 'https://res.cloudinary.com/ddbhzlzy1/image/upload/v1782286211/360ghar/360ghar/seed/hc_properties/00142-godrej-air-sector-85-2bhk-apartment/listing_images/living_room.jpg',
  },
  {
    id: 96,
    title: 'M3M Escala — 3BHK Apartment in Sector 67',
    locality: 'Sector 67',
    bedrooms: 3,
    area: 1685,
    plan: 'https://res.cloudinary.com/ddbhzlzy1/image/upload/v1782286209/360ghar/360ghar/seed/hc_properties/00123-m3m-escala-sector-67-3bhk-apartment/floor_plan.jpg',
    image: 'https://res.cloudinary.com/ddbhzlzy1/image/upload/v1782286207/360ghar/360ghar/seed/hc_properties/00123-m3m-escala-sector-67-3bhk-apartment/listing_images/living_room.jpg',
  },
] as const;

export type IllustratedTourId = (typeof illustrations)[number]['id'];
type Listing = Pick<PropertyDetail,
  | 'id' | 'title' | 'status' | 'is_available' | 'city' | 'locality' | 'bedrooms'
  | 'area_sqft' | 'floor_plan_url' | 'main_image_url' | 'tour_id' | 'virtual_tour_url'
>;

export function illustratedTourId(p: Listing): IllustratedTourId | null {
  if (listingTourUrl(p) || p.status !== 'available' || p.is_available !== true || p.city !== 'Gurugram') return null;
  const item = illustrations.find((entry) => entry.id === p.id);
  if (!item || p.title !== item.title || p.locality !== item.locality || p.bedrooms !== item.bedrooms ||
    p.area_sqft !== item.area || p.floor_plan_url !== item.plan || p.main_image_url !== item.image) return null;
  return item.id;
}

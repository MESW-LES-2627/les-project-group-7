import type { PlaceCategory } from "@prisma/client";

export interface PlaceItem {
  id: string;
  cityId?: string | null;
  osmId?: string | null;

  name: string;
  category: PlaceCategory;
  address: string;
  latitude: number;
  longitude: number;
  priceLevel?: string | null;
  /** The OpenStreetMap charge tag of a place found on the map: sent back when the place is saved (US-S11-01, #202) */
  osmCharge?: string | null;
  description?: string | null;
  averageRating: number | null;
  reviewCount: number;
  city?: { name: string; country: string };

  isVisited?: boolean;
  isDiscovered?: boolean;
}

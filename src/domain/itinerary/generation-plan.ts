import type { PlaceCategory } from "@prisma/client";
import { ratingScore } from "@/domain/reviews/rating";

/**
 * Between the places of a city and the stops of a trip (US-E8-01, #76).
 *
 * `pickCandidates` says which places the generator may choose from: the wishlist, and the best rated
 * places of the types the person chose (AC1). `placementsOf` turns what the generator planned into the
 * days and positions to save. The generator itself is behind `PlanGenerator`, so it can change without
 * changing how a generation is picked or saved.
 */

/** How many places, besides the wishlist, the generator may choose from (AC1: "top-rated"). */
export const TOP_RATED_LIMIT = 75;

/** A place of the city, as the generator needs it. */
export interface GenerationCandidate {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  category: PlaceCategory;
  priceLevel: string | null;
  averageRating: number | null;
  reviewCount: number;
  /** In the wishlist of the person: always chosen from when its type is chosen, whatever its rating. */
  isWishlist: boolean;
  openingHours: string | null;
}

/** What the generator is asked for. The hours are "HH:mm", the budget level is €, €€ or €€€. */
export interface PlanRequest {
  /** The date of each day of the trip, in order: day N is `dayDates[N - 1]`. The opening hours need it (AC6). */
  dayDates: Date[];
  budgetLevel: string;
  dayStart: string;
  dayEnd: string;
}

/** One stop of a planned day: the place and when its visit starts ("HH:mm", `null` for no time). */
export interface PlannedStop {
  placeId: string;
  visitTime: string | null;
}

export interface PlannedDay {
  /** 1 is the first day of the trip. */
  dayNumber: number;
  /** In the order of the day. */
  stops: PlannedStop[];
}

/** The generator of the itinerary: the places it may use in, the days with their stops out. */
export type PlanGenerator = (
  request: PlanRequest,
  candidates: readonly GenerationCandidate[]
) => PlannedDay[];

function byCode(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The places the generator may choose from. Only places of one of `types` are used, wishlist or not:
 * a person who chose only monuments gets only monuments.
 *
 * - The wishlist places of those types are always in, with or without reviews: the person asked for
 *   them (AC3 of the generator rules).
 * - The rest has to have at least one review, and only the best `limit` by the weighted rating of
 *   ADR-008 (`ratingScore`) stay. The plain average would put a place with one 5 star review before one
 *   with 4.7 stars from twenty reviews. Ties break on `id`, so the same places always give the same
 *   list.
 */
export function pickCandidates(
  places: readonly GenerationCandidate[],
  types: readonly PlaceCategory[],
  limit: number = TOP_RATED_LIMIT
): GenerationCandidate[] {
  const wishlist = places.filter(
    (place) => place.isWishlist && types.includes(place.category)
  );

  const rated = places
    .filter(
      (place) =>
        !place.isWishlist &&
        types.includes(place.category) &&
        place.averageRating !== null &&
        place.reviewCount > 0
    )
    .map((place) => ({
      place,
      score: ratingScore(place.averageRating, place.reviewCount) ?? 0,
    }))
    .sort((a, b) => b.score - a.score || byCode(a.place.id, b.place.id))
    .slice(0, Math.max(0, limit))
    .map(({ place }) => place);

  return [...wishlist, ...rated];
}

/** A stop to save: its day, its position in the day (from 1) and its time. */
export interface StopToSave {
  dayId: string;
  placeId: string;
  position: number;
  visitTime: string | null;
}

/**
 * The stops to save for a planned itinerary. A day the trip does not have is dropped, and a place that
 * appears twice stays only where it came first, because a place is in a trip only once.
 *
 * @param dayIds the days of the trip as `[dayNumber, id]`
 */
export function placementsOf(
  plan: readonly PlannedDay[],
  dayIds: ReadonlyMap<number, string>
): StopToSave[] {
  const planned = new Set<string>();
  const stops: StopToSave[] = [];

  for (const day of [...plan].sort((a, b) => a.dayNumber - b.dayNumber)) {
    const dayId = dayIds.get(day.dayNumber);
    if (dayId === undefined) continue;

    let position = 0;
    for (const stop of day.stops) {
      if (planned.has(stop.placeId)) continue;
      planned.add(stop.placeId);
      position += 1;
      stops.push({
        dayId,
        placeId: stop.placeId,
        position,
        visitTime: stop.visitTime,
      });
    }
  }

  return stops;
}

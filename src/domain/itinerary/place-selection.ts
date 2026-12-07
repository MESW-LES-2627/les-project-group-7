/**
 * How the generator prefers one place over another (US-E8-01, #74: AC3, AC4, AC5).
 *
 * Two questions, answered here so that `itinerary.ts` only deals with time and distance:
 * - In what order to look at the places (`rankPlaces`): wishlist first, then the best rated.
 * - Whether a place keeps the trip inside the budget (`budgetTier`). This is asked again each time a stop
 *   is chosen, against the places the trip already has. It is not decided once over the whole catalog:
 *   a city has hundreds of places and only a few become stops, so the average of the catalog says
 *   nothing about the average of the plan.
 */

import { COST_POINTS, isPriceLevel } from "../reviews/rating";
import type { BudgetLevel } from "./itinerary-settings";
import { calculateTripAverage } from "./trip-average";

export interface SelectablePlace {
  id: string;
  priceLevel?: string | null;
  averageRating?: number | null;
  isWishlist?: boolean;
}

/** The tiers of `budgetTier`. A lower tier is always taken before a higher one. */
export const WISHLIST = 0;
export const FITS_BUDGET = 1;
export const OVER_BUDGET = 2;
export type BudgetTier =
  typeof WISHLIST | typeof FITS_BUDGET | typeof OVER_BUDGET;

/**
 * The places in the order the generator looks at them: wishlist first, then the best rating, and a place
 * with no rating last. Ties break on `id`, compared by code unit and not with `localeCompare`, so the
 * order is the same on every machine and in every locale.
 *
 * @param places the candidates (not changed)
 */
export function rankPlaces<T extends SelectablePlace>(
  places: readonly T[]
): T[] {
  return [...places].sort(
    (a, b) =>
      Number(Boolean(b.isWishlist)) - Number(Boolean(a.isWishlist)) ||
      (b.averageRating ?? -1) - (a.averageRating ?? -1) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** The cost points of a place. An unknown price counts as 0: it never counts against the budget. */
export function costPoints(place: SelectablePlace): number {
  return isPriceLevel(place.priceLevel) ? COST_POINTS[place.priceLevel] : 0;
}

/**
 * Which tier a place is in, given the places the trip already counts:
 * - `WISHLIST`: always goes in (AC3), even above the budget.
 * - `FITS_BUDGET`: with it, the trip average stays at or under the level, or its own price is at or under
 *   the level (AC4). A place with an unknown price always fits: `costPoints` counts it as 0.
 * - `OVER_BUDGET`: it would push the average above the level. The generator takes it only when nothing
 *   that fits is left, the cheapest first (AC5, closest fit).
 *
 * @param place the place to classify
 * @param counted the places the average already includes: the whole wishlist and the stops chosen so far
 * @param budgetLevel the trip average the person asked for
 */
export function budgetTier(
  place: SelectablePlace,
  counted: readonly SelectablePlace[],
  budgetLevel: BudgetLevel
): BudgetTier {
  if (place.isWishlist) return WISHLIST;

  const withPlace = calculateTripAverage([...counted, place], budgetLevel);

  // A place at or under the level never pulls the average away from it. This matters when the wishlist
  // alone is already above the level: the cheap places must still be preferred over the expensive ones.
  return !withPlace.isOverBudget ||
    costPoints(place) <= COST_POINTS[budgetLevel]
    ? FITS_BUDGET
    : OVER_BUDGET;
}

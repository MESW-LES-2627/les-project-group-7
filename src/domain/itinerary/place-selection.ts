/**
 * Two facts about a place that the generator uses to prefer it (US-E8-01, #74: AC3, AC4, AC5):
 * - `rankPlaces`: the order the generator looks at the places, wishlist first, then the best weighted
 *   rating (ADR-008).
 * - `budgetTier`: whether a place keeps the trip inside the budget. The generator asks again for every
 *   stop, against the stops it already chose. A city has hundreds of places and a trip has a few stops,
 *   so the average of the catalog says nothing about the average of the plan.
 * How a tier weighs against distance and visit length is `isBetter` in `itinerary.ts`.
 */

import { COST_POINTS, isPriceLevel, ratingScore } from "../reviews/rating";
import type { BudgetLevel } from "./itinerary-settings";
import { calculateTripAverage } from "./trip-average";

export interface SelectablePlace {
  id: string;
  priceLevel?: string | null;
  averageRating?: number | null;
  /** How many reviews `averageRating` comes from: the weighted rating needs both. */
  reviewCount?: number | null;
  isWishlist?: boolean;
}

/** The tiers of `budgetTier`. The generator takes a lower tier before a higher one. */
export const WISHLIST = 0;
export const FITS_BUDGET = 1;
export const OVER_BUDGET = 2;
export type BudgetTier =
  typeof WISHLIST | typeof FITS_BUDGET | typeof OVER_BUDGET;

/**
 * The places in the order the generator looks at them: wishlist first, then the best weighted rating
 * (`ratingScore`, ADR-008, as every other list of the app), and a place with no reviews last. One review
 * of 5 does not beat 4.7 from 20 reviews. Ties break on `id`, compared by code unit and not with
 * `localeCompare`, so the order is the same on every machine and in every locale.
 *
 * @param places the candidates (not changed)
 */
export function rankPlaces<T extends SelectablePlace>(
  places: readonly T[]
): T[] {
  const score = (p: T) => ratingScore(p.averageRating, p.reviewCount) ?? -1;

  return [...places].sort(
    (a, b) =>
      Number(Boolean(b.isWishlist)) - Number(Boolean(a.isWishlist)) ||
      score(b) - score(a) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** The cost points of a place. An unknown price counts as 0. */
export function costPoints(place: SelectablePlace): number {
  return isPriceLevel(place.priceLevel) ? COST_POINTS[place.priceLevel] : 0;
}

/**
 * Which tier a place is in, given the places the trip already counts:
 * - `WISHLIST`: always goes in (AC3), even above the budget.
 * - `FITS_BUDGET`: with it, the trip average stays at or under the level, or its own price is at or under
 *   the level (AC4). A place with an unknown price fits: `costPoints` counts it as 0.
 * - `OVER_BUDGET`: it would push the average above the level. The generator takes it only when nothing
 *   that fits is left, the cheapest first (AC5, closest fit).
 *
 * @param place the place to classify
 * @param counted the stops the generator already chose: the average includes them
 * @param budgetLevel the trip average the person asked for
 */
export function budgetTier(
  place: SelectablePlace,
  counted: readonly SelectablePlace[],
  budgetLevel: BudgetLevel
): BudgetTier {
  if (place.isWishlist) return WISHLIST;

  const withPlace = calculateTripAverage([...counted, place], budgetLevel);

  // A place at or under the level pulls the average toward it. When the wishlist alone puts the trip
  // above the level, this keeps the cheap places ahead of the expensive ones.
  return !withPlace.isOverBudget ||
    costPoints(place) <= COST_POINTS[budgetLevel]
    ? FITS_BUDGET
    : OVER_BUDGET;
}

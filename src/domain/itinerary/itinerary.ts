/**
 * Architecture Summary:
 * Pure domain module of the itinerary generator (US-E8-01, #74).
 * `place-selection.ts` says which place is preferred (wishlist, budget); this module spreads the places
 * over the days by time and distance.
 *
 * Domain Policies:
 * - Day window: the first stop starts at `dayStartMinute`; a stop is placed only if its visit ends by
 *   `dayEndMinute` (the walk to it comes before the visit).
 * - Choice of the next stop (`isBetter`): wishlist, then what keeps the trip average at or under the
 *   budget, then the rest cheapest first; inside a tier, the nearest to the last stop, so a day stays in
 *   one area. The budget tier is worked out again for every stop, against the stops already chosen.
 * - Lunch: one restaurant per day, the nearest to the last stop, starting between `LUNCH_START` and
 *   `LUNCH_END`. A restaurant is not an ordinary stop while a sight still fits. A morning visit after
 *   which no restaurant can be reached by `LUNCH_END` waits for the afternoon (`leavesTimeForLunch`).
 * - Deterministic: the same places give the same plan, whatever the order of the input.
 *
 * Times are minutes after midnight. Turning them into "HH:mm" and checking opening hours is #75.
 */

import type { PlaceCategory } from "@prisma/client";
import { haversineDistanceKm, estimateWalkingMinutes } from "../catalog/geo";
import type { BudgetLevel } from "./itinerary-settings";
import {
  budgetTier,
  costPoints,
  OVER_BUDGET,
  rankPlaces,
  type BudgetTier,
} from "./place-selection";
import { calculateTripAverage, type TripAverageResult } from "./trip-average";

/** Lunch window, 12:00 to 14:30. A lunch starts no earlier than the first and no later than the second. */
export const LUNCH_START = 12 * 60;
export const LUNCH_END = 14 * 60 + 30;

/** Minutes of a visit per category, when the place has no `visitDurationMinutes` of its own. */
export const VISIT_MINUTES: Record<PlaceCategory, number> = {
  RESTAURANT: 60,
  MUSEUM: 90,
  MONUMENT: 45,
  PARK: 60,
  CAFE: 30,
  BAR: 60,
  OTHER: 45,
};

/**
 * Represents a place candidate to be scheduled in an itinerary.
 */
export interface PlaceCandidate {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  category: PlaceCategory;
  priceLevel?: string | null;
  averageRating?: number | null;
  /** A place of the trip's wishlist: always included. */
  isWishlist?: boolean;
  /** Overrides `VISIT_MINUTES` for this place. */
  visitDurationMinutes?: number;
}

/**
 * What the generator needs to know about the trip.
 */
export interface GeneratorConstraints {
  numberOfDays: number;
  budgetLevel: BudgetLevel;
  /** First stop of the day starts here: 540 for 09:00. */
  dayStartMinute: number;
  /** A visit has to end by here: 1200 for 20:00. */
  dayEndMinute: number;
}

/**
 * A scheduled stop within an itinerary day.
 */
export interface ScheduledStop {
  place: PlaceCandidate;
  position: number;
  /** When the visit starts, after the walk, in minutes after midnight. */
  startMinute: number;
  visitDurationMinutes: number;
  walkingMinutesFromPrevious: number;
  isLunch: boolean;
}

/**
 * Plan for a single day of a trip.
 */
export interface DayPlan {
  dayNumber: number;
  stops: ScheduledStop[];
  /** Minutes of walks and visits. A wait before lunch (when the morning ends early) is not counted. */
  totalDurationMinutes: number;
}

/**
 * Output of the itinerary generator algorithm.
 */
export interface ItineraryPlan {
  days: DayPlan[];
  excludedPlaces: PlaceCandidate[];
  /** The average of all scheduled stops against the budget level (AC4). */
  tripAverage: TripAverageResult;
}

/** A place that would fit the day now: when it would start, and how it compares with the others. */
interface Option {
  place: PlaceCandidate;
  startMinute: number;
  duration: number;
  walk: number;
  distanceKm: number;
  tier: BudgetTier;
}

/**
 * Whether option `o` should be taken before `than`. The first difference decides:
 * 1. the tier: wishlist (AC3), then what fits the budget (AC4), then the rest;
 * 2. above the budget, the cheapest (AC5, closest fit);
 * 3. the distance from the last stop, so a day stays in one area (AC2).
 * Equal options are not better, so the first one in rank order wins: the plan does not depend on the
 * order of the input. The first stop of a day has no last stop (every distance is 0): it is the best ranked.
 */
function isBetter(o: Option, than: Option): boolean {
  if (o.tier !== than.tier) return o.tier < than.tier;

  if (o.tier === OVER_BUDGET && costPoints(o.place) !== costPoints(than.place))
    return costPoints(o.place) < costPoints(than.place);

  return o.distanceKm < than.distanceKm;
}

const isRestaurant = (p: PlaceCandidate) => p.category === "RESTAURANT";

const distanceKm = (a: PlaceCandidate, b: PlaceCandidate) =>
  haversineDistanceKm(a.latitude, a.longitude, b.latitude, b.longitude);

const walkMinutes = (a: PlaceCandidate, b: PlaceCandidate) =>
  estimateWalkingMinutes(distanceKm(a, b));

const visitMinutes = (p: PlaceCandidate) =>
  p.visitDurationMinutes ?? VISIT_MINUTES[p.category];

/**
 * Generates a day-by-day itinerary from candidate places, deterministically.
 *
 * @param constraints days, budget level and the window of the day
 * @param candidates places available to schedule
 * @returns the days, the places that fit no day, and the average of the trip
 */
export function generateItinerary(
  constraints: GeneratorConstraints,
  candidates: PlaceCandidate[]
): ItineraryPlan {
  const { dayStartMinute, dayEndMinute, budgetLevel } = constraints;

  // The places not scheduled yet, best ranked first. What is left at the end fits no day.
  const pool = rankPlaces(candidates);

  // The stops chosen so far: the budget tier of the next one is checked against their average. A wishlist
  // place counts once it is a stop (it is chosen first anyway); one that fits no day must not count.
  const counted: PlaceCandidate[] = [];

  const days: DayPlan[] = Array.from(
    { length: Math.max(0, constraints.numberOfDays) },
    (_, i) => ({ dayNumber: i + 1, stops: [], totalDurationMinutes: 0 })
  );

  for (const day of days) {
    let clock = dayStartMinute;
    let last: PlaceCandidate | null = null;
    let lunchDone = false;

    /** The places that still fit the window, with when they would start and their tier. */
    const options = (
      accept: (place: PlaceCandidate) => boolean,
      lunch: boolean
    ): Option[] => {
      const result: Option[] = [];
      for (const place of pool) {
        if (!accept(place)) continue;

        const km = last ? distanceKm(last, place) : 0;
        const walk = estimateWalkingMinutes(km);
        const duration = visitMinutes(place);
        const arrival = last ? clock + walk : clock;
        // A lunch never starts before LUNCH_START: if the morning ends early, the person waits
        const startMinute = lunch ? Math.max(arrival, LUNCH_START) : arrival;

        if (startMinute + duration > dayEndMinute) continue;
        if (lunch && startMinute > LUNCH_END) continue;

        const tier = budgetTier(place, counted, budgetLevel);
        result.push({
          place,
          startMinute,
          duration,
          walk,
          distanceKm: km,
          tier,
        });
      }
      return result;
    };

    const best = (list: Option[]): Option | undefined =>
      list.reduce<Option | undefined>(
        (chosen, o) => (!chosen || isBetter(o, chosen) ? o : chosen),
        undefined
      );

    const schedule = (o: Option, isLunch: boolean) => {
      day.stops.push({
        place: o.place,
        position: day.stops.length + 1,
        startMinute: o.startMinute,
        visitDurationMinutes: o.duration,
        walkingMinutesFromPrevious: o.walk,
        isLunch,
      });
      day.totalDurationMinutes += o.walk + o.duration;
      clock = o.startMinute + o.duration;
      last = o.place;
      pool.splice(pool.indexOf(o.place), 1);
      counted.push(o.place);
    };

    /** Tries the lunch of the day once: the best restaurant that can start inside the lunch window. */
    const haveLunch = (): boolean => {
      lunchDone = true;
      const lunch = best(options(isRestaurant, true));
      if (lunch) schedule(lunch, true);
      return lunch !== undefined;
    };

    /**
     * Whether a morning visit still lets the day have lunch: after it, some restaurant left can start inside
     * the lunch window (the walk counts) and end by `dayEndMinute`. If not, the visit waits for the afternoon.
     * A wishlist place does not wait when no afternoon can hold it, even after the shortest lunch and the
     * walk back: it must go in (AC3), so the morning may be its only chance.
     */
    const leavesTimeForLunch = (o: Option, restaurants: PlaceCandidate[]) => {
      if (lunchDone) return true;

      const visitEnd = o.startMinute + o.duration;
      const lunchStillPossible = restaurants.some((r) => {
        const lunchStart = Math.max(
          visitEnd + walkMinutes(o.place, r),
          LUNCH_START
        );
        return (
          lunchStart <= LUNCH_END &&
          lunchStart + visitMinutes(r) <= dayEndMinute
        );
      });
      const fitsAfterLunch = restaurants.some(
        (r) =>
          LUNCH_START +
            visitMinutes(r) +
            walkMinutes(r, o.place) +
            o.duration <=
          dayEndMinute
      );

      return (
        lunchStillPossible || (o.place.isWishlist === true && !fitsAfterLunch)
      );
    };

    while (pool.length > 0) {
      if (!lunchDone && clock >= LUNCH_START && haveLunch()) continue;

      // A restaurant is a meal, not a sight: it is not an ordinary stop while a sight still fits.
      // A wishlist restaurant must go in (AC3): after the lunch it is an ordinary stop like any wishlist place.
      const sights = options(
        (p) => !isRestaurant(p) || (lunchDone && p.isWishlist === true),
        false
      );
      const restaurants = pool.filter(isRestaurant);
      let next = best(sights.filter((o) => leavesTimeForLunch(o, restaurants)));

      if (!next && !lunchDone) {
        // No morning sight leaves time for lunch: have it now (it starts at LUNCH_START at the earliest)
        if (haveLunch()) continue;
        // No lunch is possible today: the sights held back for it can go in after all
        next = best(sights);
      }

      // Only restaurants fit: they fill the day as ordinary stops, so the days are still full (AC5)
      next ??= best(options(isRestaurant, false));

      if (!next) break;
      schedule(next, false);
    }
  }

  const scheduled = days.flatMap((d) => d.stops.map((s) => s.place));

  return {
    days,
    excludedPlaces: pool,
    tripAverage: calculateTripAverage(scheduled, budgetLevel),
  };
}

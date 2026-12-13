/**
 * Architecture Summary:
 * Pure domain module of the itinerary generator (US-E8-01, #74). It spreads the places over the days:
 * `place-selection.ts` gives the rank order and the budget tier of a place, `isBetter` below picks the
 * next stop among the places that fit.
 *
 * Domain Policies:
 * - Day window: the first stop starts at `dayStartMinute`; a stop is placed only if its visit ends by
 *   `dayEndMinute` (the walk to it comes before the visit).
 * - A day has five phases. Morning: sights that end by `MORNING_END`. Lunch: one restaurant starting
 *   between `LUNCH_START` and `LUNCH_END`, or no lunch if none fits. Afternoon: sights, up to the dinner.
 *   Dinner: one restaurant starting between `DINNER_START` and `DINNER_END` and ending by the end of the
 *   day. Evening: bars and what is left of the sights. A restaurant is only a lunch or a dinner, one of
 *   each at most per day, and never a stop between sights (AC13). A bar starts no earlier than
 *   `BAR_START` (AC14). A wishlist restaurant or bar that fits none of its times is left out, like a
 *   wishlist visit that is too long (accepted limit of AC3).
 * - A wishlist visit too long for the morning keeps the morning to `LUNCH_START`, so the afternoon can
 *   hold it. One longer than both the morning and the afternoon fits no day and goes to
 *   `excludedPlaces` (accepted limit of AC3, team decision, PR #211).
 * - The nearest place is always taken next, and a wishlist place comes before any other: wishlist places
 *   far apart can give a day with long walks (accepted limit of AC3). "Top-rated" (AC1) is chosen by the
 *   caller (#76), which passes only the best places; here the distance decides and the rating breaks ties.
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
  WISHLIST,
  type BudgetTier,
} from "./place-selection";
import { calculateTripAverage, type TripAverageResult } from "./trip-average";

/** Lunch window, 12:00 to 14:30. A lunch starts no earlier than the first and no later than the second. */
export const LUNCH_START = 12 * 60;
export const LUNCH_END = 14 * 60 + 30;

/** Dinner window, 19:00 to 21:00: a dinner starts no earlier than the first and no later than the second. */
export const DINNER_START = 19 * 60;
export const DINNER_END = 21 * 60;

/** A bar starts no earlier than 17:00 (AC14). */
export const BAR_START = 17 * 60;

/** Before lunch, a stop must end by 14:00. The half hour to `LUNCH_END` leaves time to walk to lunch. */
export const MORNING_END = 14 * 60;

/** Minutes of a visit per category, when the place has no `visitDurationMinutes` of its own. */
export const VISIT_MINUTES: Record<PlaceCategory, number> = {
  RESTAURANT: 90,
  MUSEUM: 90,
  MONUMENT: 60,
  PARK: 60,
  CAFE: 45,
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
  /** How many reviews `averageRating` comes from: the rank uses both (ADR-008). */
  reviewCount?: number | null;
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
  isDinner: boolean;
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
 * 3. the distance from the last stop, so a day stays in one area (AC2);
 * 4. on the wishlist, at the same distance, the longest visit (AC3).
 * On a tie the first one in rank order wins, so the order of the input does not change the plan.
 * The first stop of a day has no last stop: every distance is 0 and the best ranked wins.
 */
function isBetter(o: Option, than: Option): boolean {
  if (o.tier !== than.tier) return o.tier < than.tier;

  if (o.tier === OVER_BUDGET && costPoints(o.place) !== costPoints(than.place))
    return costPoints(o.place) < costPoints(than.place);

  if (o.distanceKm !== than.distanceKm) return o.distanceKm < than.distanceKm;

  // Same distance (the first stop of a day): a long wishlist visit may fit only an empty morning
  return o.tier === WISHLIST && o.duration > than.duration;
}

const isRestaurant = (p: PlaceCandidate) => p.category === "RESTAURANT";
const isBar = (p: PlaceCandidate) => p.category === "BAR";

const distanceKm = (a: PlaceCandidate, b: PlaceCandidate) =>
  haversineDistanceKm(a.latitude, a.longitude, b.latitude, b.longitude);

const visitMinutes = (p: PlaceCandidate) =>
  p.visitDurationMinutes ?? VISIT_MINUTES[p.category];

/**
 * Builds a day-by-day itinerary from candidate places. The same places give the same plan.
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

  // The stops chosen so far: `budgetTier` checks the next place against their average. A wishlist place
  // counts once it is a stop, so one that fits no day stays out of the average.
  const counted: PlaceCandidate[] = [];

  const days: DayPlan[] = Array.from(
    { length: Math.max(0, constraints.numberOfDays) },
    (_, i) => ({ dayNumber: i + 1, stops: [], totalDurationMinutes: 0 })
  );

  for (const day of days) {
    let clock = dayStartMinute;
    let last: PlaceCandidate | null = null;

    /**
     * The places that `accept` takes and that fit now: the visit starts no earlier than `notBefore` and
     * no later than `latestStart`, and ends by `endBy`.
     */
    const options = (
      accept: (place: PlaceCandidate) => boolean,
      endBy: number,
      notBefore = 0,
      latestStart = Infinity
    ): Option[] => {
      const result: Option[] = [];
      for (const place of pool) {
        if (!accept(place)) continue;

        const km = last ? distanceKm(last, place) : 0;
        const walk = estimateWalkingMinutes(km);
        const duration = visitMinutes(place);
        // A lunch never starts before LUNCH_START, nor a bar before BAR_START (AC14): the person waits
        const startMinute = Math.max(
          last ? clock + walk : clock,
          notBefore,
          isBar(place) ? BAR_START : 0
        );
        if (startMinute + duration > endBy || startMinute > latestStart)
          continue;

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

    const schedule = (o: Option, meal: "lunch" | "dinner" | null) => {
      day.stops.push({
        place: o.place,
        position: day.stops.length + 1,
        startMinute: o.startMinute,
        visitDurationMinutes: o.duration,
        walkingMinutesFromPrevious: o.walk,
        isLunch: meal === "lunch",
        isDinner: meal === "dinner",
      });
      day.totalDurationMinutes += o.walk + o.duration;
      clock = o.startMinute + o.duration;
      last = o.place;
      pool.splice(pool.indexOf(o.place), 1);
      counted.push(o.place);
    };

    // A wishlist visit too long for the morning fits the afternoon only if lunch is early: then the
    // morning ends at LUNCH_START, so the stops before it do not push lunch to 14:00 (AC3)
    const longWishlistWaits = pool.some(
      (p) =>
        p.isWishlist &&
        dayStartMinute + visitMinutes(p) > MORNING_END &&
        LUNCH_START + VISIT_MINUTES.RESTAURANT + visitMinutes(p) <= dayEndMinute
    );
    const morningEnd = Math.min(
      longWishlistWaits ? LUNCH_START : MORNING_END,
      dayEndMinute
    );
    let next: Option | undefined;
    const sight = (p: PlaceCandidate) => !isRestaurant(p) && !isBar(p);

    // Morning: sights only, until lunch time
    while (clock < LUNCH_START && (next = best(options(sight, morningEnd))))
      schedule(next, null);

    // Lunch: the best restaurant that can start inside the window. If none fits, the day has no lunch.
    const lunch = best(
      options(isRestaurant, dayEndMinute, LUNCH_START, LUNCH_END)
    );
    if (lunch) schedule(lunch, "lunch");

    // Afternoon: sights, up to the time of dinner when a dinner is possible (AC13)
    const dinnerPossible =
      pool.some(isRestaurant) &&
      DINNER_START + VISIT_MINUTES.RESTAURANT <= dayEndMinute;
    const afternoonEnd = dinnerPossible ? DINNER_START : dayEndMinute;
    while ((next = best(options(sight, afternoonEnd)))) schedule(next, null);

    // Dinner: the best restaurant that can start inside the window, and ends by the end of the day
    const dinner = best(
      options(isRestaurant, dayEndMinute, DINNER_START, DINNER_END)
    );
    if (dinner) schedule(dinner, "dinner");

    // Evening: bars (from 17:00, AC14) and what is left of the sights, until the end of the day
    while ((next = best(options((p) => !isRestaurant(p), dayEndMinute))))
      schedule(next, null);
  }

  const scheduled = days.flatMap((d) => d.stops.map((s) => s.place));

  return {
    days,
    excludedPlaces: pool,
    tripAverage: calculateTripAverage(scheduled, budgetLevel),
  };
}

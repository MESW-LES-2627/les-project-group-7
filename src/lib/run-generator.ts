import { generateItinerary } from "@/domain/itinerary/itinerary";
import { isBudgetLevel } from "@/domain/itinerary/itinerary-settings";
import {
  type GenerationCandidate,
  type PlanGenerator,
  type PlannedDay,
} from "@/domain/itinerary/generation-plan";
import { ratingScore } from "@/domain/reviews/rating";

/**
 * The generator of the itinerary as the generation uses it (US-E8-01, #76).
 *
 * This is the only place that knows the shape of the generator of `domain/itinerary/itinerary.ts`.
 * TEMPORARY: it uses the generator that is in `dev` now. When the generator rules (#74, PR #211) and the
 * visit times (#75) are merged, only the body of `runGenerator` changes: the wishlist and the budget
 * come from the new rules and the visit time comes from the plan.
 */

function toTime(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export const runGenerator: PlanGenerator = (request, candidates) => {
  const startMinute = minutesOf(request.dayStart);
  const hours = Math.max(0, (minutesOf(request.dayEnd) - startMinute) / 60);

  // The wishlist first, then the best weighted rating, so the day starts with what matters most
  const ordered: GenerationCandidate[] = [...candidates].sort(
    (a, b) =>
      Number(b.isWishlist) - Number(a.isWishlist) ||
      (ratingScore(b.averageRating, b.reviewCount) ?? 0) -
        (ratingScore(a.averageRating, a.reviewCount) ?? 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );

  const plan = generateItinerary(
    {
      numberOfDays: request.numberOfDays,
      maxHoursPerDay: hours,
      dailyBudgetLevel: isBudgetLevel(request.budgetLevel)
        ? request.budgetLevel
        : null,
    },
    ordered.map((place) => ({
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      priceLevel: place.priceLevel,
      averageRating: place.averageRating,
    }))
  );

  return plan.days.map((day): PlannedDay => {
    let minute = startMinute;
    return {
      dayNumber: day.dayNumber,
      stops: day.stops.map((stop) => {
        minute += stop.walkingMinutesFromPrevious;
        const visitTime = toTime(minute);
        minute += stop.visitDurationMinutes;
        return { placeId: stop.place.id, visitTime };
      }),
    };
  });
};

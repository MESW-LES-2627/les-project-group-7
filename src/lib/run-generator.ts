import { generateItinerary } from "@/domain/itinerary/itinerary";
import { isBudgetLevel } from "@/domain/itinerary/itinerary-settings";
import {
  type PlanGenerator,
  type PlannedDay,
} from "@/domain/itinerary/generation-plan";

/**
 * The generator of the itinerary as the generation uses it (US-E8-01, #76).
 *
 * This is the only place that knows the shape of the generator of `domain/itinerary/itinerary.ts`
 * (rules of #74). It passes the opening hours of each place, so a stop is never given a time at which
 * its place is closed (#75, AC6).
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
  const plan = generateItinerary(
    {
      dayDates: request.dayDates,
      // The budget level is required and was checked before (AC10); `€€€` would not limit the plan
      budgetLevel: isBudgetLevel(request.budgetLevel)
        ? request.budgetLevel
        : "€€€",
      dayStartMinute: minutesOf(request.dayStart),
      dayEndMinute: minutesOf(request.dayEnd),
    },
    candidates.map((place) => ({
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      category: place.category,
      priceLevel: place.priceLevel,
      averageRating: place.averageRating,
      reviewCount: place.reviewCount,
      isWishlist: place.isWishlist,
      openingHours: place.openingHours,
    }))
  );

  return plan.days.map((day): PlannedDay => ({
    dayNumber: day.dayNumber,
    stops: day.stops.map((stop) => ({
      placeId: stop.place.id,
      visitTime: toTime(stop.startMinute),
    })),
  }));
};

import type { PlaceCategory } from "@prisma/client";
import type { GenerationInput } from "@/domain/itinerary/generation-input";
import {
  pickCandidates,
  placementsOf,
  type GenerationCandidate,
  type PlanGenerator,
} from "@/domain/itinerary/generation-plan";
import { saveGenerationSettings } from "@/lib/generation-settings";
import {
  listStops,
  lockItinerary,
  type StopsTransaction,
} from "@/lib/trip-stops";
import type { StopRecord } from "@/domain/itinerary/stop-response";

/**
 * Generates the itinerary of a trip and saves it (US-E8-01, #76), in the transaction it is given.
 *
 * It takes the lock of the itinerary first, like every other writer of the stops, so a generation never
 * runs at the same time as an edit. A trip that already has stops is only replaced when the person has
 * confirmed (AC9): without `replace` the answer is `HAS_STOPS` and nothing is changed. A generation that
 * finds no place changes nothing either, so the person keeps what they had.
 */

export type GenerationResult =
  | {
      ok: true;
      stops: StopRecord[];
      mode: "GENERATED";
      /** The wishlist places the generator could not fit in any day: the person is told (AC3). */
      leftOut: LeftOutPlace[];
    }
  | { ok: false; reason: "NO_TRIP" }
  | { ok: false; reason: "HAS_STOPS"; stopCount: number }
  | { ok: false; reason: "NO_PLACES" };

export interface LeftOutPlace {
  id: string;
  name: string;
}

export const HAS_STOPS_MESSAGE =
  "This trip already has stops. Generating again replaces them";

export const NO_PLACES_MESSAGE =
  "No place of these types was found for this trip. Choose more types or other hours";

const PLACE_SELECT = {
  id: true,
  name: true,
  latitude: true,
  longitude: true,
  category: true,
  priceLevel: true,
  averageRating: true,
  reviewCount: true,
  openingHours: true,
} as const;

/**
 * The places of the city the generator may use: only the chosen types, and of those the wishlist of the
 * person and the places that have reviews (the best of them are picked by `pickCandidates`).
 */
async function loadPlaces(
  tx: StopsTransaction,
  cityId: string,
  userId: string,
  types: readonly PlaceCategory[]
): Promise<GenerationCandidate[]> {
  const wishlist = await tx.savedPlace.findMany({
    where: { userId, type: "WISHLIST", place: { cityId } },
    select: { placeId: true },
  });
  const wishlistIds = wishlist.map((saved) => saved.placeId);

  const places = await tx.place.findMany({
    where: {
      cityId,
      category: { in: [...types] },
      OR: [{ id: { in: wishlistIds } }, { reviewCount: { gt: 0 } }],
    },
    select: PLACE_SELECT,
  });

  const wishlisted = new Set(wishlistIds);
  return places.map((place) => ({
    ...place,
    isWishlist: wishlisted.has(place.id),
  }));
}

export async function generateAndSaveItinerary(
  tx: StopsTransaction,
  tripId: string,
  userId: string,
  input: GenerationInput,
  options: { replace: boolean; generate: PlanGenerator }
): Promise<GenerationResult> {
  if (!(await lockItinerary(tx, tripId, userId))) {
    return { ok: false, reason: "NO_TRIP" };
  }

  const trip = await tx.trip.findFirst({
    where: { id: tripId, userId },
    select: {
      cityId: true,
      days: {
        select: { id: true, dayNumber: true, date: true },
        orderBy: { dayNumber: "asc" },
      },
      itinerary: { select: { id: true } },
    },
  });
  if (!trip?.itinerary) {
    return { ok: false, reason: "NO_TRIP" };
  }
  const itineraryId = trip.itinerary.id;

  const stopCount = await tx.itineraryStop.count({ where: { itineraryId } });
  if (stopCount > 0 && !options.replace) {
    return { ok: false, reason: "HAS_STOPS", stopCount };
  }

  const candidates = pickCandidates(
    await loadPlaces(tx, trip.cityId, userId, input.types),
    input.types
  );

  const plan = options.generate(
    {
      dayDates: trip.days.map((day) => day.date),
      budgetLevel: input.budgetLevel,
      dayStart: input.dayStart,
      dayEnd: input.dayEnd,
    },
    candidates
  );
  const stops = placementsOf(
    plan,
    new Map(trip.days.map((day) => [day.dayNumber, day.id]))
  );
  if (stops.length === 0) {
    return { ok: false, reason: "NO_PLACES" };
  }

  await tx.itineraryStop.deleteMany({ where: { itineraryId } });
  await tx.itineraryStop.createMany({
    data: stops.map((stop) => ({ itineraryId, ...stop })),
  });
  await saveGenerationSettings(tx, tripId, input);

  // A wishlist place is always asked for, so one that is in no day is said to the person, not dropped.
  const placed = new Set(stops.map((stop) => stop.placeId));
  const leftOut = candidates
    .filter((place) => place.isWishlist && !placed.has(place.id))
    .map(({ id, name }) => ({ id, name }));

  return {
    ok: true,
    stops: await listStops(tx, itineraryId),
    mode: "GENERATED",
    leftOut,
  };
}

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerationInput } from "@/domain/itinerary/generation-input";
import type { PlanGenerator } from "@/domain/itinerary/generation-plan";
import type { StopsTransaction } from "@/lib/trip-stops";

const { lockItinerary, listStops } = vi.hoisted(() => ({
  lockItinerary: vi.fn(),
  listStops: vi.fn(),
}));

vi.mock("@/lib/trip-stops", () => ({ lockItinerary, listStops }));

import { generateAndSaveItinerary } from "./generate-itinerary";

const input: GenerationInput = {
  budgetLevel: "€€",
  dayStart: "09:00",
  dayEnd: "20:00",
  types: ["MUSEUM", "PARK"],
};

const PLACE = {
  name: "n",
  latitude: 41.15,
  longitude: -8.62,
  category: "MUSEUM",
  priceLevel: null,
  averageRating: 4.5,
  reviewCount: 12,
  openingHours: null,
};

function makeTx(
  options: {
    trip?: unknown;
    stopCount?: number;
    places?: unknown[];
    wishlist?: string[];
  } = {}
) {
  const trip =
    "trip" in options
      ? options.trip
      : {
          cityId: "porto",
          days: [
            { id: "d1", dayNumber: 1, date: new Date("2026-12-14T00:00:00Z") },
            { id: "d2", dayNumber: 2, date: new Date("2026-12-15T00:00:00Z") },
          ],
          itinerary: { id: "i1" },
        };
  const tx = {
    trip: { findFirst: vi.fn().mockResolvedValue(trip) },
    savedPlace: {
      findMany: vi
        .fn()
        .mockResolvedValue(
          (options.wishlist ?? []).map((placeId) => ({ placeId }))
        ),
    },
    place: {
      findMany: vi
        .fn()
        .mockResolvedValue(options.places ?? [{ id: "a", ...PLACE }]),
    },
    itineraryStop: {
      count: vi.fn().mockResolvedValue(options.stopCount ?? 0),
      deleteMany: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({}),
    },
    itinerary: { update: vi.fn().mockResolvedValue({}) },
  };
  return { tx, db: tx as unknown as StopsTransaction };
}

const plan: PlanGenerator = () => [
  {
    dayNumber: 1,
    stops: [
      { placeId: "a", visitTime: "09:00" },
      { placeId: "b", visitTime: "10:30" },
    ],
  },
  { dayNumber: 2, stops: [{ placeId: "c", visitTime: "09:00" }] },
];

beforeEach(() => {
  vi.clearAllMocks();
  lockItinerary.mockResolvedValue(true);
  listStops.mockResolvedValue([{ id: "s1" }]);
});

// @covers US-E8-01 AC1 AC3 AC9 AC12
describe("generateAndSaveItinerary", () => {
  it("replaces the stops with the planned ones and saves the settings, in this order", async () => {
    const { tx, db } = makeTx({ stopCount: 0 });

    const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: false,
      generate: plan,
    });

    expect(result).toEqual({
      ok: true,
      stops: [{ id: "s1" }],
      mode: "GENERATED",
      leftOut: [],
    });
    expect(tx.itineraryStop.createMany).toHaveBeenCalledWith({
      data: [
        {
          itineraryId: "i1",
          dayId: "d1",
          placeId: "a",
          position: 1,
          visitTime: "09:00",
        },
        {
          itineraryId: "i1",
          dayId: "d1",
          placeId: "b",
          position: 2,
          visitTime: "10:30",
        },
        {
          itineraryId: "i1",
          dayId: "d2",
          placeId: "c",
          position: 1,
          visitTime: "09:00",
        },
      ],
    });
    expect(tx.itinerary.update).toHaveBeenCalledWith({
      where: { tripId: "t1" },
      data: {
        mode: "GENERATED",
        budgetLevel: "€€",
        dayStart: "09:00",
        dayEnd: "20:00",
      },
    });
    expect(
      tx.itineraryStop.deleteMany.mock.invocationCallOrder[0]
    ).toBeLessThan(tx.itineraryStop.createMany.mock.invocationCallOrder[0]);
  });

  it("answers the wishlist places that fit no day, and only those (AC3)", async () => {
    // "w1" is planned, "w2" and "w3" are wishlist places the generator did not place, and "x" is a
    // place from the best rated that was not placed either: only the wishlist is promised to the person.
    const { db } = makeTx({
      places: [
        { id: "w1", ...PLACE, name: "Wish one" },
        { id: "w2", ...PLACE, name: "Wish two" },
        { id: "w3", ...PLACE, name: "Wish three" },
        { id: "x", ...PLACE, name: "Rated" },
      ],
      wishlist: ["w1", "w2", "w3"],
    });
    const generate: PlanGenerator = () => [
      { dayNumber: 1, stops: [{ placeId: "w1", visitTime: "09:00" }] },
    ];

    const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: false,
      generate,
    });

    expect(result).toMatchObject({
      ok: true,
      leftOut: [
        { id: "w2", name: "Wish two" },
        { id: "w3", name: "Wish three" },
      ],
    });
  });

  it("takes the lock of the itinerary before anything else (the owner is checked there)", async () => {
    lockItinerary.mockResolvedValue(false);
    const { tx, db } = makeTx();

    const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: true,
      generate: plan,
    });

    expect(result).toEqual({ ok: false, reason: "NO_TRIP" });
    expect(lockItinerary).toHaveBeenCalledWith(db, "t1", "u1");
    expect(tx.itineraryStop.deleteMany).not.toHaveBeenCalled();
  });

  it("answers NO_TRIP for a trip without an itinerary", async () => {
    const { db } = makeTx({ trip: null });

    expect(
      await generateAndSaveItinerary(db, "t1", "u1", input, {
        replace: true,
        generate: plan,
      })
    ).toEqual({ ok: false, reason: "NO_TRIP" });
  });

  describe("a trip that already has stops (AC9)", () => {
    it("is not replaced without a confirmation, and nothing is changed", async () => {
      const { tx, db } = makeTx({ stopCount: 4 });
      const generate = vi.fn(plan);

      const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
        replace: false,
        generate,
      });

      expect(result).toEqual({ ok: false, reason: "HAS_STOPS", stopCount: 4 });
      expect(generate).not.toHaveBeenCalled();
      expect(tx.itineraryStop.deleteMany).not.toHaveBeenCalled();
      expect(tx.itineraryStop.createMany).not.toHaveBeenCalled();
      expect(tx.itinerary.update).not.toHaveBeenCalled();
    });

    it("is replaced once the person confirmed", async () => {
      const { tx, db } = makeTx({ stopCount: 4 });

      const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
        replace: true,
        generate: plan,
      });

      expect(result.ok).toBe(true);
      expect(tx.itineraryStop.deleteMany).toHaveBeenCalledWith({
        where: { itineraryId: "i1" },
      });
    });
  });

  it("changes nothing when the generator plans no stop, so the person keeps what they had", async () => {
    const { tx, db } = makeTx({ stopCount: 3 });

    const result = await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: true,
      generate: () => [{ dayNumber: 1, stops: [] }],
    });

    expect(result).toEqual({ ok: false, reason: "NO_PLACES" });
    expect(tx.itineraryStop.deleteMany).not.toHaveBeenCalled();
    expect(tx.itinerary.update).not.toHaveBeenCalled();
  });

  it("gives the generator the days, the settings and the best rated places of the types (AC1)", async () => {
    const { db } = makeTx({
      places: [
        { id: "weak", ...PLACE, averageRating: 5, reviewCount: 1 },
        { id: "strong", ...PLACE, averageRating: 4.7, reviewCount: 20 },
      ],
    });
    const generate = vi.fn(plan);

    await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: false,
      generate,
    });

    const [request, candidates] = generate.mock.calls[0];
    expect(request).toEqual({
      dayDates: [
        new Date("2026-12-14T00:00:00Z"),
        new Date("2026-12-15T00:00:00Z"),
      ],
      budgetLevel: "€€",
      dayStart: "09:00",
      dayEnd: "20:00",
    });
    expect(candidates.map((place) => place.id)).toEqual(["strong", "weak"]);
  });

  it("reads the places of the city of the trip: the places of the chosen types that are in the wishlist of the user or have reviews", async () => {
    const { tx, db } = makeTx({ wishlist: ["w1"] });

    await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: false,
      generate: plan,
    });

    expect(tx.savedPlace.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", type: "WISHLIST", place: { cityId: "porto" } },
      select: { placeId: true },
    });
    expect(tx.place.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          cityId: "porto",
          category: { in: ["MUSEUM", "PARK"] },
          OR: [{ id: { in: ["w1"] } }, { reviewCount: { gt: 0 } }],
        },
      })
    );
  });

  it("marks the wishlist places as wishlist for the generator", async () => {
    const { db } = makeTx({
      wishlist: ["w1"],
      places: [{ id: "w1", ...PLACE, averageRating: null, reviewCount: 0 }],
    });
    const generate = vi.fn(plan);

    await generateAndSaveItinerary(db, "t1", "u1", input, {
      replace: false,
      generate,
    });

    expect(generate.mock.calls[0][1]).toEqual([
      expect.objectContaining({ id: "w1", isWishlist: true }),
    ]);
  });
});

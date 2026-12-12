import { describe, expect, it } from "vitest";
import {
  pickCandidates,
  placementsOf,
  TOP_RATED_LIMIT,
  type GenerationCandidate,
  type PlannedDay,
} from "./generation-plan";

function place(
  id: string,
  overrides: Partial<GenerationCandidate> = {}
): GenerationCandidate {
  return {
    id,
    name: `Place ${id}`,
    latitude: 41.15,
    longitude: -8.62,
    category: "MONUMENT",
    priceLevel: null,
    averageRating: 4,
    reviewCount: 10,
    isWishlist: false,
    openingHours: null,
    ...overrides,
  };
}

const ids = (places: GenerationCandidate[]) => places.map((p) => p.id);

describe("pickCandidates", () => {
  it("keeps only the places of the chosen types", () => {
    const places = [
      place("a", { category: "MUSEUM" }),
      place("b", { category: "BAR" }),
      place("c", { category: "PARK" }),
    ];

    expect(ids(pickCandidates(places, ["MUSEUM", "PARK"])).sort()).toEqual([
      "a",
      "c",
    ]);
  });

  it("ranks by the weighted rating, not by the plain average (ADR-008)", () => {
    const places = [
      place("one-review", { averageRating: 5, reviewCount: 1 }),
      place("many-reviews", { averageRating: 4.7, reviewCount: 20 }),
    ];

    expect(ids(pickCandidates(places, ["MONUMENT"]))).toEqual([
      "many-reviews",
      "one-review",
    ]);
  });

  it("keeps only the best `limit` places", () => {
    const places = Array.from({ length: 10 }, (_, i) =>
      place(`p${i}`, { averageRating: 3 + i / 10, reviewCount: 20 })
    );

    expect(ids(pickCandidates(places, ["MONUMENT"], 3))).toEqual([
      "p9",
      "p8",
      "p7",
    ]);
  });

  it("uses a limit of 75 places by default", () => {
    const places = Array.from({ length: 100 }, (_, i) =>
      place(`p${String(i).padStart(3, "0")}`)
    );

    expect(TOP_RATED_LIMIT).toBe(75);
    expect(pickCandidates(places, ["MONUMENT"])).toHaveLength(75);
  });

  it("leaves out places without a review", () => {
    const places = [
      place("none", { averageRating: null, reviewCount: 0 }),
      place("zero", { averageRating: 5, reviewCount: 0 }),
      place("rated"),
    ];

    expect(ids(pickCandidates(places, ["MONUMENT"]))).toEqual(["rated"]);
  });

  it("always includes the wishlist places of the chosen types, with or without reviews, and does not count them in the limit", () => {
    const places = [
      place("wish-monument", {
        isWishlist: true,
        averageRating: null,
        reviewCount: 0,
      }),
      place("a", { averageRating: 4.9, reviewCount: 30 }),
      place("b", { averageRating: 4.8, reviewCount: 30 }),
    ];

    const picked = pickCandidates(places, ["MONUMENT"], 1);

    expect(ids(picked)).toEqual(["wish-monument", "a"]);
  });

  it("leaves out a wishlist place of a type that was not chosen", () => {
    const places = [
      place("wish-bar", { category: "BAR", isWishlist: true }),
      place("wish-monument", { isWishlist: true }),
    ];

    expect(ids(pickCandidates(places, ["MONUMENT"]))).toEqual([
      "wish-monument",
    ]);
  });

  it("breaks ties on the id, so the same places give the same list", () => {
    const places = [place("b"), place("c"), place("a")];

    expect(ids(pickCandidates(places, ["MONUMENT"]))).toEqual(["a", "b", "c"]);
    expect(ids(pickCandidates([...places].reverse(), ["MONUMENT"]))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("answers nothing when no type is chosen and there is no wishlist", () => {
    expect(pickCandidates([place("a")], [])).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const places = [place("b"), place("a")];

    pickCandidates(places, ["MONUMENT"]);

    expect(ids(places)).toEqual(["b", "a"]);
  });
});

describe("placementsOf", () => {
  const dayIds = new Map([
    [1, "d1"],
    [2, "d2"],
  ]);

  it("gives each stop its day, its position from 1 and its time", () => {
    const plan: PlannedDay[] = [
      {
        dayNumber: 1,
        stops: [
          { placeId: "a", visitTime: "09:00" },
          { placeId: "b", visitTime: "10:30" },
        ],
      },
      { dayNumber: 2, stops: [{ placeId: "c", visitTime: null }] },
    ];

    expect(placementsOf(plan, dayIds)).toEqual([
      { dayId: "d1", placeId: "a", position: 1, visitTime: "09:00" },
      { dayId: "d1", placeId: "b", position: 2, visitTime: "10:30" },
      { dayId: "d2", placeId: "c", position: 1, visitTime: null },
    ]);
  });

  it("drops a day the trip does not have", () => {
    const plan: PlannedDay[] = [
      { dayNumber: 3, stops: [{ placeId: "a", visitTime: null }] },
      { dayNumber: 1, stops: [{ placeId: "b", visitTime: null }] },
    ];

    expect(placementsOf(plan, dayIds).map((s) => s.placeId)).toEqual(["b"]);
  });

  it("keeps a place only once, where it came first, and closes the gap in the positions", () => {
    const plan: PlannedDay[] = [
      {
        dayNumber: 1,
        stops: [
          { placeId: "a", visitTime: null },
          { placeId: "b", visitTime: null },
        ],
      },
      {
        dayNumber: 2,
        stops: [
          { placeId: "b", visitTime: null },
          { placeId: "c", visitTime: null },
        ],
      },
    ];

    expect(
      placementsOf(plan, dayIds).map((s) => [s.dayId, s.placeId, s.position])
    ).toEqual([
      ["d1", "a", 1],
      ["d1", "b", 2],
      ["d2", "c", 1],
    ]);
  });

  it("reads the days in order of their number, whatever the order of the plan", () => {
    const plan: PlannedDay[] = [
      { dayNumber: 2, stops: [{ placeId: "b", visitTime: null }] },
      { dayNumber: 1, stops: [{ placeId: "a", visitTime: null }] },
    ];

    expect(placementsOf(plan, dayIds).map((s) => s.placeId)).toEqual([
      "a",
      "b",
    ]);
  });

  it("answers nothing for an empty plan", () => {
    expect(placementsOf([], dayIds)).toEqual([]);
  });
});

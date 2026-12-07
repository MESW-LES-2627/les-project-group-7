import { describe, it, expect } from "vitest";
import { estimateWalkingMinutes, haversineDistanceKm } from "../catalog/geo";
import {
  generateItinerary,
  LUNCH_END,
  LUNCH_START,
  type GeneratorConstraints,
  type PlaceCandidate,
} from "./itinerary";

const NINE = 9 * 60;
const TWENTY = 20 * 60;

const constraints = (
  over: Partial<GeneratorConstraints> = {}
): GeneratorConstraints => ({
  numberOfDays: 1,
  budgetLevel: "€€€",
  dayStartMinute: NINE,
  dayEndMinute: TWENTY,
  ...over,
});

const place = (
  id: string,
  latitude: number,
  longitude: number,
  over: Partial<PlaceCandidate> = {}
): PlaceCandidate => ({
  id,
  name: id,
  latitude,
  longitude,
  category: "MONUMENT",
  visitDurationMinutes: 60,
  ...over,
});

const ids = (stops: { place: { id: string } }[]) =>
  stops.map((s) => s.place.id);

// Torre dos Clérigos and Livraria Lello are 250 m apart, Serralves is ~4 km away
const clerigos = (over: Partial<PlaceCandidate> = {}) =>
  place("clerigos", 41.1458, -8.6146, over);
const lello = (over: Partial<PlaceCandidate> = {}) =>
  place("lello", 41.1469, -8.6149, over);
const serralves = (over: Partial<PlaceCandidate> = {}) =>
  place("serralves", 41.1596, -8.6596, over);

describe("generateItinerary: day window", () => {
  it("starts the first stop of a day at dayStartMinute", () => {
    const result = generateItinerary(constraints(), [clerigos()]);

    expect(result.days[0].stops[0].startMinute).toBe(NINE);
    expect(result.days[0].stops[0].walkingMinutesFromPrevious).toBe(0);
  });

  it("starts a stop after the walk and the visit of the stop before", () => {
    const walk = estimateWalkingMinutes(
      haversineDistanceKm(41.1458, -8.6146, 41.1469, -8.6149)
    );

    const result = generateItinerary(constraints(), [
      clerigos({ averageRating: 5 }),
      lello({ averageRating: 4 }),
    ]);

    const [first, second] = result.days[0].stops;
    expect(first.place.id).toBe("clerigos");
    expect(second.walkingMinutesFromPrevious).toBe(walk);
    expect(second.startMinute).toBe(NINE + 60 + walk);
  });

  it("places a stop only if its visit ends by dayEndMinute", () => {
    // Serralves is ~4 km away: the walk plus 60 minutes does not fit in the 30 minutes left
    const result = generateItinerary(constraints({ dayEndMinute: NINE + 90 }), [
      clerigos({ averageRating: 5 }),
      serralves({ averageRating: 4 }),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["clerigos"]);
    expect(result.excludedPlaces.map((p) => p.id)).toEqual(["serralves"]);
  });

  it("moves what fits no day to excludedPlaces", () => {
    const result = generateItinerary(
      constraints({ numberOfDays: 2, dayEndMinute: NINE + 180 }),
      [
        clerigos({ visitDurationMinutes: 120 }),
        lello({ visitDurationMinutes: 120 }),
        serralves({ visitDurationMinutes: 180 }),
      ]
    );

    expect(ids(result.days[0].stops)).toEqual(["clerigos"]);
    expect(ids(result.days[1].stops)).toEqual(["lello"]);
    expect(result.excludedPlaces.map((p) => p.id)).toEqual(["serralves"]);
  });

  it("uses the duration of the category when a place has none of its own", () => {
    const result = generateItinerary(constraints(), [
      clerigos({ visitDurationMinutes: undefined, category: "MUSEUM" }),
    ]);

    expect(result.days[0].stops[0].visitDurationMinutes).toBe(90);
  });

  it("returns empty days for no days or no places, and never throws", () => {
    expect(
      generateItinerary(constraints({ numberOfDays: 0 }), [clerigos()])
    ).toMatchObject({
      days: [],
      excludedPlaces: [{ id: "clerigos" }],
    });

    const empty = generateItinerary(constraints({ numberOfDays: 2 }), []);
    expect(empty.days.map((d) => d.stops)).toEqual([[], []]);
    expect(empty.tripAverage.averageCostPoints).toBeNull();
  });

  it("has a walk of 0 between two places on the same coordinates", () => {
    const result = generateItinerary(constraints(), [
      place("a", 41.15, -8.61, { averageRating: 5 }),
      place("b", 41.15, -8.61, { averageRating: 4 }),
    ]);

    expect(result.days[0].stops[1].walkingMinutesFromPrevious).toBe(0);
    expect(result.days[0].stops[1].startMinute).toBe(NINE + 60);
  });
});

describe("generateItinerary: grouped by distance (AC2)", () => {
  it("picks the nearest place as the next stop instead of jumping across the city", () => {
    const result = generateItinerary(constraints(), [
      clerigos({ averageRating: 5 }),
      serralves({ averageRating: 4.8 }),
      lello({ averageRating: 4.7 }),
    ]);

    expect(ids(result.days[0].stops)).toEqual([
      "clerigos",
      "lello",
      "serralves",
    ]);
  });

  it("gives each day the places of one area", () => {
    // Two areas ~11 km apart, 3 places each. Ratings interleave them in the ranking.
    const a = (n: number, rating: number) =>
      place(`a${n}`, 41.15 + n * 0.001, -8.61, {
        averageRating: rating,
        visitDurationMinutes: 50,
      });
    const b = (n: number, rating: number) =>
      place(`b${n}`, 41.25 + n * 0.001, -8.61, {
        averageRating: rating,
        visitDurationMinutes: 50,
      });

    const result = generateItinerary(
      constraints({ numberOfDays: 2, dayEndMinute: NINE + 180 }),
      [a(1, 5), b(1, 4.9), a(2, 4.8), b(2, 4.7), a(3, 4.6), b(3, 4.5)]
    );

    expect(ids(result.days[0].stops).sort()).toEqual(["a1", "a2", "a3"]);
    expect(ids(result.days[1].stops).sort()).toEqual(["b1", "b2", "b3"]);
  });
});

describe("generateItinerary: budget, wishlist, closest fit (AC3, AC4, AC5)", () => {
  // All within 200 m, so the walk between them is 1 to 3 minutes
  const free = (over: Partial<PlaceCandidate> = {}) =>
    place("free", 41.1486, -8.6258, { priceLevel: "FREE", ...over });
  const cheap = (over: Partial<PlaceCandidate> = {}) =>
    place("cheap", 41.1487, -8.6258, { priceLevel: "€", ...over });
  const expensive = (over: Partial<PlaceCandidate> = {}) =>
    place("expensive", 41.1495, -8.6258, { priceLevel: "€€€", ...over });

  it("keeps the expensive place for last when the days have room for two", () => {
    const result = generateItinerary(
      constraints({ budgetLevel: "€", dayEndMinute: NINE + 130 }),
      [expensive(), cheap(), free()]
    );

    expect(ids(result.days[0].stops).sort()).toEqual(["cheap", "free"]);
    expect(result.excludedPlaces.map((p) => p.id)).toEqual(["expensive"]);
  });

  it("prefers a place that fits the budget over a nearer one that does not", () => {
    const result = generateItinerary(constraints({ budgetLevel: "€" }), [
      cheap({ averageRating: 5 }),
      expensive({ latitude: 41.1488 }),
      free({ latitude: 41.15 }),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["cheap", "free", "expensive"]);
  });

  it("includes every wishlist place, before the others", () => {
    const result = generateItinerary(
      constraints({ budgetLevel: "€", dayEndMinute: NINE + 130 }),
      [
        cheap({ averageRating: 5 }),
        free({ averageRating: 4 }),
        expensive({ id: "w1", isWishlist: true }),
        expensive({ id: "w2", isWishlist: true, latitude: 41.1496 }),
      ]
    );

    expect(ids(result.days[0].stops).sort()).toEqual(["w1", "w2"]);
  });

  it("reports the average and that it is above the level when the wishlist alone is above it", () => {
    const result = generateItinerary(constraints({ budgetLevel: "€" }), [
      expensive({ isWishlist: true }),
    ]);

    expect(result.tripAverage).toMatchObject({
      averageCostPoints: 3,
      isOverBudget: true,
    });
  });

  it("fills the days with the closest fit when the city has too few cheap places (AC5)", () => {
    const result = generateItinerary(constraints({ budgetLevel: "€" }), [
      expensive({ id: "e1" }),
      expensive({ id: "e2", priceLevel: "€€" }),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["e2", "e1"]);
  });

  it("reports an average at the level when enough places fit it", () => {
    const result = generateItinerary(constraints({ budgetLevel: "€€" }), [
      cheap(),
      free(),
      expensive({ averageRating: 5 }),
    ]);

    expect(result.tripAverage.isOverBudget).toBe(false);
  });

  it("keeps the average at the level when the city has more places than the days can hold (AC4)", () => {
    // Review finding 1. Three €€€ places right next to the first stop, three free ones ~1 km away, and
    // a 4-hour day. Choosing by distance alone gives start, e1, e2, e3: an average of 2.25, above €.
    const start = place("start", 41.15, -8.61, {
      priceLevel: "FREE",
      averageRating: 5,
    });
    const expensiveNear = [1, 2, 3].map((n) =>
      place(`e${n}`, 41.15 + n * 0.0002, -8.61, {
        priceLevel: "€€€",
        averageRating: 3,
      })
    );
    const freeFar = [1, 2, 3].map((n) =>
      place(`f${n}`, 41.16 + n * 0.0001, -8.61, {
        priceLevel: "FREE",
        averageRating: 4,
      })
    );

    const result = generateItinerary(
      constraints({ budgetLevel: "€", dayEndMinute: NINE + 240 }),
      [start, ...expensiveNear, ...freeFar]
    );

    expect(result.tripAverage.isOverBudget).toBe(false);
  });

  it("does not count a wishlist place that fits no day towards the average", () => {
    // Review 2, finding 2. The three free wishlist places last 5 h and the day has 2 h: they are left out.
    // Counted anyway, they would let the €€ place x "fit" next to e; the plan would be e, x (2.5).
    const longFree = [1, 2, 3].map((n) =>
      place(`w${n}`, 41.15, -8.61, {
        isWishlist: true,
        priceLevel: "FREE",
        visitDurationMinutes: 300,
      })
    );
    const result = generateItinerary(
      constraints({ budgetLevel: "€", dayEndMinute: NINE + 125 }),
      [
        ...longFree,
        place("e", 41.15, -8.61, { isWishlist: true, priceLevel: "€€€" }),
        place("x", 41.1501, -8.61, { priceLevel: "€€" }),
        place("z", 41.152, -8.61, { priceLevel: "FREE" }),
      ]
    );

    expect(ids(result.days[0].stops)).toEqual(["e", "z"]);
  });

  it("has no average when every price is unknown, and filters nothing", () => {
    const result = generateItinerary(constraints({ budgetLevel: "€" }), [
      clerigos(),
      lello(),
    ]);

    expect(result.days[0].stops).toHaveLength(2);
    expect(result.tripAverage.averageCostPoints).toBeNull();
  });
});

describe("generateItinerary: lunch (AC2)", () => {
  // A morning of 3 monuments of 65 minutes from 09:00: it ends a little after 12:15, inside the lunch window
  const morning = (latitude = 41.15, prefix = "m", rating = 5) =>
    [0, 1, 2].map((n) =>
      place(`${prefix}${n + 1}`, latitude + n * 0.0001, -8.61, {
        averageRating: rating - n / 10,
        visitDurationMinutes: 65,
      })
    );
  const restaurant = (id: string, latitude: number, over = {}) =>
    place(id, latitude, -8.61, {
      category: "RESTAURANT",
      visitDurationMinutes: 60,
      ...over,
    });

  it("puts the nearest restaurant after the last morning stop, at lunch time", () => {
    const result = generateItinerary(constraints(), [
      ...morning(),
      restaurant("far", 41.17),
      restaurant("near", 41.1503),
    ]);

    const stops = result.days[0].stops;
    const lunch = stops.find((s) => s.isLunch)!;

    expect(lunch.place.id).toBe("near");
    expect(lunch.startMinute).toBeGreaterThanOrEqual(LUNCH_START);
    expect(lunch.startMinute).toBeLessThanOrEqual(LUNCH_END);
    expect(ids(stops.slice(0, 3))).toEqual(["m1", "m2", "m3"]);
    expect(stops[3]).toBe(lunch);
  });

  it("does not use a restaurant as a morning stop", () => {
    const result = generateItinerary(constraints(), [
      restaurant("r", 41.15, { averageRating: 5 }),
      ...morning(),
    ]);

    const stops = result.days[0].stops;
    expect(stops[0].place.id).toBe("m1");
    expect(stops.filter((s) => s.isLunch)).toHaveLength(1);
  });

  it("has lunch at lunch time even when the morning has no more places", () => {
    const result = generateItinerary(constraints(), [
      place("m1", 41.15, -8.61),
      restaurant("r", 41.1501),
    ]);

    const lunch = result.days[0].stops[1];
    expect(lunch.isLunch).toBe(true);
    expect(lunch.startMinute).toBe(LUNCH_START);
  });

  it("has no lunch when no restaurant is left", () => {
    const result = generateItinerary(constraints(), morning());

    expect(result.days[0].stops.some((s) => s.isLunch)).toBe(false);
  });

  it("keeps a long visit for the afternoon when it would leave no time for lunch", () => {
    // Review finding 3. a ends at 11:30; b (181 min) would end after 14:30 and the lunch would be lost.
    const result = generateItinerary(constraints(), [
      place("a", 41.15, -8.61, { averageRating: 5, visitDurationMinutes: 150 }),
      place("b", 41.1501, -8.61, {
        averageRating: 4,
        visitDurationMinutes: 181,
      }),
      restaurant("r", 41.1502),
    ]);

    const stops = result.days[0].stops;
    expect(ids(stops)).toEqual(["a", "r", "b"]);
    expect(stops[1].isLunch).toBe(true);
  });

  it("counts the walk to the restaurant when it holds a morning visit back", () => {
    // b would end at 14:30 exactly, but the restaurant is ~450 m away: lunch would start after 14:30
    const result = generateItinerary(constraints(), [
      place("a", 41.15, -8.61, { averageRating: 5, visitDurationMinutes: 150 }),
      place("b", 41.15, -8.61, { averageRating: 4, visitDurationMinutes: 180 }),
      restaurant("r", 41.154),
    ]);

    const stops = result.days[0].stops;
    expect(ids(stops)).toEqual(["a", "r", "b"]);
    expect(stops[1].isLunch).toBe(true);
  });

  it("holds a wishlist visit back for the afternoon too, when the afternoon can hold it", () => {
    // 09:00 + 6 h would end at 15:00, past 14:30. After lunch (12:00 to 13:00) it ends at 19:00, before 20:00.
    const result = generateItinerary(constraints(), [
      place("long", 41.15, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 6 * 60,
      }),
      restaurant("r", 41.1501),
    ]);

    const stops = result.days[0].stops;
    expect(ids(stops)).toEqual(["r", "long"]);
    expect(stops[0].isLunch).toBe(true);
  });

  it("does not hold back a wishlist visit that no afternoon can hold, and has no lunch then", () => {
    // The day ends at 16:00: after a lunch, 13:00 + 6 h is too late. The morning is its only chance (AC3).
    const result = generateItinerary(constraints({ dayEndMinute: 16 * 60 }), [
      place("long", 41.15, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 6 * 60,
      }),
      restaurant("r", 41.1501),
    ]);

    // Nothing else is left, so the restaurant is then an ordinary stop
    const stops = result.days[0].stops;
    expect(stops.some((s) => s.isLunch)).toBe(false);
    expect(ids(stops)).toEqual(["long", "r"]);
  });

  it("includes a wishlist restaurant even when it is not the lunch (AC3)", () => {
    // Review 2, finding 1. Two wishlist restaurants and a day full of sights: one is the lunch, the
    // other must still go in instead of a sight that is not on the wishlist.
    const sights = Array.from({ length: 10 }, (_, n) =>
      place(`s${n}`, 41.15 + n * 0.0001, -8.611)
    );

    const result = generateItinerary(constraints(), [
      ...sights,
      restaurant("wa", 41.1502, { isWishlist: true }),
      restaurant("wb", 41.1504, { isWishlist: true }),
    ]);

    expect(ids(result.days[0].stops)).toEqual(
      expect.arrayContaining(["wa", "wb"])
    );
  });

  it("uses the real lunch length and walk when it decides a wishlist visit has no other chance", () => {
    // Review 2, finding 3. Day 11:00 to 16:00. The only restaurant is ~47 min away and lasts 2 h, so
    // after lunch the museum (170 min) can never fit. It must take the morning, even with no lunch then.
    const result = generateItinerary(
      constraints({ dayStartMinute: 11 * 60, dayEndMinute: 16 * 60 }),
      [
        place("m", 41.15, -8.61, {
          isWishlist: true,
          visitDurationMinutes: 170,
        }),
        restaurant("r", 41.174, { visitDurationMinutes: 120 }),
      ]
    );

    expect(ids(result.days[0].stops)).toContain("m");
  });

  it("does not fill the afternoon with restaurants while a sight is left", () => {
    // Review finding 2. Four restaurants 10 m apart next to the morning, a park ~300 m away.
    const restaurants = [1, 2, 3, 4].map((n) =>
      restaurant(`r${n}`, 41.1503 + n * 0.0001)
    );
    const park = place("park", 41.153, -8.61, { category: "PARK" });

    const result = generateItinerary(constraints(), [
      ...morning(),
      ...restaurants,
      park,
    ]);

    const stops = result.days[0].stops;
    expect(stops[3].isLunch).toBe(true);
    expect(stops[4].place.id).toBe("park");
  });

  it("has one lunch per day", () => {
    // The window ends at 14:30, so a day cannot reach the other area
    const result = generateItinerary(
      constraints({ numberOfDays: 2, dayEndMinute: LUNCH_END }),
      [
        ...morning(41.15, "m", 5),
        ...morning(41.25, "n", 3),
        restaurant("r1", 41.1503),
        restaurant("r2", 41.2503),
      ]
    );

    expect(result.days.map((d) => ids(d.stops))).toEqual([
      ["m1", "m2", "m3", "r1"],
      ["n1", "n2", "n3", "r2"],
    ]);
    for (const day of result.days) {
      expect(day.stops.filter((s) => s.isLunch)).toHaveLength(1);
    }
  });
});

describe("generateItinerary: deterministic", () => {
  it("gives the same plan for the same places in another order", () => {
    const places = [
      clerigos({ averageRating: 4 }),
      lello({ averageRating: 4 }),
      serralves({ averageRating: 4 }),
      place("r", 41.147, -8.615, { category: "RESTAURANT" }),
      place("w", 41.15, -8.62, { isWishlist: true, priceLevel: "€€€" }),
    ];
    const c = constraints({ numberOfDays: 2, budgetLevel: "€€" });

    const forward = generateItinerary(c, places);
    const backward = generateItinerary(c, [...places].reverse());

    expect(backward.days.map((d) => ids(d.stops))).toEqual(
      forward.days.map((d) => ids(d.stops))
    );
  });
});

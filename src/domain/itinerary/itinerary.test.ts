import { describe, it, expect } from "vitest";
import { estimateWalkingMinutes, haversineDistanceKm } from "../catalog/geo";
import {
  BAR_START,
  DINNER_END,
  DINNER_START,
  generateItinerary,
  LUNCH_END,
  LUNCH_START,
  MORNING_END,
  VISIT_MINUTES,
  type GeneratorConstraints,
  type PlaceCandidate,
} from "./itinerary";

const NINE = 9 * 60;
const TWENTY = 20 * 60;
const TWENTY_TWO = 22 * 60;

// The dates of `n` days in a row from Monday 14 Dec 2026, at midnight UTC like Day.date
const days = (n: number) =>
  Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 14 + i)));

const constraints = (
  over: Partial<GeneratorConstraints> = {}
): GeneratorConstraints => ({
  dayDates: days(1),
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
  // The same count for every place, so the weighted rating keeps the order of the averages
  reviewCount: 10,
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

// @covers US-E8-01 AC2 AC3 AC4 AC5 AC7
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
      constraints({ dayDates: days(2), dayEndMinute: NINE + 180 }),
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

  it("returns empty days for no days or no places", () => {
    expect(
      generateItinerary(constraints({ dayDates: days(0) }), [clerigos()])
    ).toMatchObject({
      days: [],
      excludedPlaces: [{ id: "clerigos" }],
    });

    const empty = generateItinerary(constraints({ dayDates: days(2) }), []);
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
      constraints({ dayDates: days(2), dayEndMinute: NINE + 180 }),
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

  it("keeps a morning visit that ends at MORNING_END, and sends one that ends later to the afternoon", () => {
    // a ends at 11:30. b of 150 min ends at 14:00 exactly; b of 151 min ends at 14:01.
    const day = (bMinutes: number) =>
      generateItinerary(constraints(), [
        place("a", 41.15, -8.61, {
          averageRating: 5,
          visitDurationMinutes: 150,
        }),
        place("b", 41.15, -8.61, {
          averageRating: 4,
          visitDurationMinutes: bMinutes,
        }),
        restaurant("r", 41.1501),
      ]).days[0].stops;

    expect(MORNING_END).toBe(14 * 60);
    expect(ids(day(150))).toEqual(["a", "b", "r"]);
    expect(ids(day(151))).toEqual(["a", "r", "b"]);
    expect(day(151)[1].isLunch).toBe(true);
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

  it("keeps the morning short when a wishlist visit fits only an afternoon that starts after a 12:00 lunch (AC3)", () => {
    // Every morning could run to 13:50 (170 + 120 min), lunch to 14:50, and 6 h would end at 20:50.
    // With the morning cut at 12:00, lunch ends at 13:00 and the 6 h visit ends by 19:00.
    const sights = Array.from({ length: 20 }, (_, n) =>
      place(
        `s${n}`,
        41.15,
        -8.61,
        n % 2
          ? { averageRating: 4, visitDurationMinutes: 120 }
          : { averageRating: 5, visitDurationMinutes: 170 }
      )
    );

    const result = generateItinerary(constraints({ dayDates: days(3) }), [
      ...sights,
      place("long", 41.15, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 6 * 60,
      }),
      restaurant("r1", 41.1501),
      restaurant("r2", 41.1501),
      restaurant("r3", 41.1501),
    ]);

    const day = result.days.find((d) => ids(d.stops).includes("long"));
    expect(day).toBeDefined();
    expect(day!.stops.find((s) => s.isLunch)?.startMinute).toBe(LUNCH_START);
  });

  it("leaves out a wishlist visit longer than both the morning and the afternoon", () => {
    // Accepted limit of AC3 (team decision, PR #211). The day ends at 16:00: 6 h ends after 14:00 in the
    // morning and after 16:00 once lunch is over, so the visit goes to excludedPlaces.
    const result = generateItinerary(constraints({ dayEndMinute: 16 * 60 }), [
      place("long", 41.15, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 6 * 60,
      }),
      restaurant("r", 41.1501),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["r"]);
    expect(result.excludedPlaces.map((p) => p.id)).toEqual(["long"]);
  });

  it("puts the longest wishlist visit first, so a short one does not take the morning it needs", () => {
    // Day of 09:00 to 18:00. The 5 h visit fits only the morning (09:00 to 14:00); the 1 h visit,
    // better rated, fits after lunch. Taken in rank order, the 1 h visit would push the 5 h one out.
    const result = generateItinerary(constraints({ dayEndMinute: 18 * 60 }), [
      place("short", 41.15, -8.61, { isWishlist: true, averageRating: 5 }),
      place("long", 41.151, -8.61, {
        isWishlist: true,
        averageRating: 4,
        visitDurationMinutes: 5 * 60,
      }),
      restaurant("r", 41.1505),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["long", "r", "short"]);
    expect(result.excludedPlaces).toEqual([]);
  });

  it("keeps the wishlist in one area: after the first stop the nearest wins over the longest (AC2)", () => {
    // a and c are in the centre, b and d about 5 km north. b is longer than c, but going to b and back
    // costs two long walks; the nearest first keeps it to one.
    const result = generateItinerary(constraints(), [
      place("a", 41.15, -8.61, { isWishlist: true, visitDurationMinutes: 120 }),
      place("b", 41.195, -8.61, { isWishlist: true, visitDurationMinutes: 90 }),
      place("c", 41.1505, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 45,
      }),
      place("d", 41.1951, -8.61, {
        isWishlist: true,
        visitDurationMinutes: 30,
      }),
    ]);

    expect(ids(result.days[0].stops)).toEqual(["a", "c", "d", "b"]);
  });

  it("gives a second wishlist restaurant the dinner of the day (AC3, AC13)", () => {
    // Review 2, finding 1. Two wishlist restaurants and a day full of sights: one is the lunch, the
    // other must still go in instead of a sight that is not on the wishlist. It takes the dinner.
    const sights = Array.from({ length: 10 }, (_, n) =>
      place(`s${n}`, 41.15 + n * 0.0001, -8.611)
    );

    const result = generateItinerary(
      constraints({ dayEndMinute: TWENTY_TWO }),
      [
        ...sights,
        restaurant("wa", 41.1502, { isWishlist: true }),
        restaurant("wb", 41.1504, { isWishlist: true }),
      ]
    );

    expect(ids(result.days[0].stops)).toEqual(
      expect.arrayContaining(["wa", "wb"])
    );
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
      constraints({ dayDates: days(2), dayEndMinute: LUNCH_END }),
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
    const c = constraints({ dayDates: days(2), budgetLevel: "€€" });

    const forward = generateItinerary(c, places);
    const backward = generateItinerary(c, [...places].reverse());

    expect(backward.days.map((d) => ids(d.stops))).toEqual(
      forward.days.map((d) => ids(d.stops))
    );
  });
});

describe("generateItinerary: weighted rating (ADR-008, review of PR #211)", () => {
  it("starts the day at the place with many good reviews, not at one with a single 5", () => {
    const plan = generateItinerary(constraints(), [
      clerigos({ averageRating: 5, reviewCount: 1 }),
      lello({ averageRating: 4.7, reviewCount: 20 }),
    ]);

    expect(ids(plan.days[0].stops)[0]).toBe("lello");
  });
});

// @covers US-E8-01 AC6
describe("opening hours (#75, AC6)", () => {
  const MONDAY = days(1);
  const visit = (openingHours: string, dayStartMinute = NINE) =>
    generateItinerary(constraints({ dayStartMinute, dayDates: MONDAY }), [
      clerigos({ openingHours }),
    ]);

  it("never gives a visit time at which the place is closed: one open only after the day ends is left out", () => {
    const plan = visit("Mo-Su 21:00-23:00");

    expect(plan.days[0].stops).toEqual([]);
    expect(plan.excludedPlaces.map((p) => p.id)).toEqual(["clerigos"]);
  });

  it("waits for a place to open when no other place is open", () => {
    const [stop] = visit("Mo-Su 15:00-19:00").days[0].stops;

    expect(stop.startMinute).toBe(15 * 60);
    expect(stop.visitTime).toBe("15:00");
  });

  it("does not wait when another place is open now", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({ openingHours: "Mo-Su 10:00-18:00", averageRating: 5 }),
      lello({ averageRating: 4 }),
    ]);

    expect(ids(plan.days[0].stops)).toEqual(["lello", "clerigos"]);
    expect(plan.days[0].stops[1].startMinute).toBeGreaterThanOrEqual(10 * 60);
  });

  it("gives lunch when the restaurant opens, inside the lunch window", () => {
    const plan = generateItinerary(
      constraints({ dayStartMinute: LUNCH_START, dayDates: MONDAY }),
      [
        clerigos({
          category: "RESTAURANT",
          openingHours: "Mo-Su 12:30-23:00",
        }),
      ]
    );

    expect(plan.days[0].stops[0]).toMatchObject({
      isLunch: true,
      visitTime: "12:30",
    });
  });

  it("checks a visit that ends after midnight against the hours of the next day", () => {
    const lateCafe = (openingHours: string) =>
      generateItinerary(
        constraints({
          dayStartMinute: 23 * 60 + 30,
          dayEndMinute: 24 * 60,
          dayDates: MONDAY,
        }),
        [clerigos({ openingHours, visitDurationMinutes: 30 })]
      ).days[0].stops;

    // It closes at midnight, 30 minutes after the visit would start
    expect(lateCafe("Mo-Su 18:00-24:00")).toEqual([]);
    expect(lateCafe("Mo-Su 18:00-02:00")[0].visitTime).toBe("23:30");
  });

  it("starts a visit at least 1 hour before the place closes", () => {
    expect(visit("Mo-Su 08:00-09:30").days[0].stops).toEqual([]);
    expect(visit("Mo-Su 08:00-09:59").days[0].stops).toEqual([]);

    const [stop] = visit("Mo-Su 08:00-10:00").days[0].stops;
    expect(stop.startMinute).toBe(NINE);
    expect(stop.visitTime).toBe("09:00");
  });

  it("gives a visit longer than 1 hour only when the place is open until it ends", () => {
    const longVisit = (openingHours: string) =>
      generateItinerary(constraints({ dayDates: MONDAY }), [
        clerigos({ openingHours, visitDurationMinutes: 90 }),
      ]);

    // The visit takes 90 minutes: at 09:00 this place is open for the next hour, and not until 10:30
    const tooShort = longVisit("Mo-Su 08:00-10:15");
    expect(tooShort.days[0].stops).toEqual([]);
    expect(tooShort.excludedPlaces.map((p) => p.id)).toEqual(["clerigos"]);

    // It may end exactly when the place closes
    expect(longVisit("Mo-Su 08:00-10:30").days[0].stops[0].visitTime).toBe(
      "09:00"
    );
  });

  it("does not put a break in the second hour of a visit: it waits for the place to open again", () => {
    const [stop] = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({
        visitDurationMinutes: 90,
        openingHours: "Mo-Su 08:00-10:10,10:40-18:00",
      }),
    ]).days[0].stops;

    expect(stop.visitTime).toBe("10:45");
  });

  it("waits for the place that opens first, not for the one that ranks best", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({ isWishlist: true, openingHours: "Mo-Su 17:00-20:00" }),
      lello({ openingHours: "Mo-Su 15:00-16:30" }),
    ]);

    expect(ids(plan.days[0].stops)).toEqual(["lello", "clerigos"]);
    expect(plan.days[0].stops[0].visitTime).toBe("15:00");
    expect(plan.excludedPlaces).toEqual([]);
  });

  it("does not wait in the morning for a sight that opens after lunch time, so lunch keeps its place", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({ openingHours: "Mo-Su 13:00-18:00" }),
      place("far-restaurant", 41.1728, -8.6146, {
        category: "RESTAURANT",
        visitDurationMinutes: 60,
      }),
    ]);

    const [first, second] = plan.days[0].stops;
    expect(first).toMatchObject({
      isLunch: true,
      visitTime: "12:00",
    });
    expect(second.place.id).toBe("clerigos");
    expect(second.startMinute).toBeGreaterThanOrEqual(13 * 60);
  });

  it("refuses a visit that meets a break in the middle of its hour", () => {
    const plan = visit("Mo-Su 09:00-09:30,09:45-18:00");

    // 09:00 is open and 09:59 is open, but 09:30 to 09:45 is closed
    expect(plan.days[0].stops[0].startMinute).toBeGreaterThanOrEqual(
      9 * 60 + 45
    );
  });

  it("gives lunch to a wishlist restaurant that opens inside the lunch window before an ordinary one that is open", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({
        id: "wish",
        name: "wish",
        category: "RESTAURANT",
        isWishlist: true,
        openingHours: "Mo-Su 12:30-23:00",
      }),
      lello({ id: "plain", name: "plain", category: "RESTAURANT" }),
    ]);

    const lunch = plan.days[0].stops.find((stop) => stop.isLunch);
    expect(lunch?.place.id).toBe("wish");
    expect(lunch?.visitTime).toBe("12:30");
  });

  it("refuses an invalid date instead of ignoring the hours of that day", () => {
    expect(() =>
      generateItinerary(constraints({ dayDates: [new Date(NaN)] }), [
        clerigos(),
      ])
    ).toThrow(/invalid date/);
  });

  it("keeps a wishlist place that opens late: a sight that would use up its time does not go first (AC3)", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({
        id: "museum",
        name: "museum",
        isWishlist: true,
        visitDurationMinutes: 120,
        openingHours: "Mo-Su 18:00-20:00",
      }),
      lello({
        visitDurationMinutes: 90,
        openingHours: "Mo-Su 17:30-20:00",
      }),
    ]);

    expect(ids(plan.days[0].stops)).toEqual(["museum"]);
    expect(plan.excludedPlaces.map((p) => p.id)).toEqual(["lello"]);
  });

  it("gives lunch to a restaurant that is open at 12:00 before a better ranked one that opens at 14:00", () => {
    const plan = generateItinerary(constraints({ dayDates: MONDAY }), [
      clerigos({
        id: "late",
        name: "late",
        category: "RESTAURANT",
        averageRating: 5,
        openingHours: "Mo-Su 14:00-23:00",
      }),
      lello({
        id: "plain",
        name: "plain",
        category: "RESTAURANT",
        averageRating: 3,
      }),
    ]);

    const lunch = plan.days[0].stops.find((stop) => stop.isLunch);
    expect(lunch?.place.id).toBe("plain");
    expect(lunch?.visitTime).toBe("12:00");
  });

  it("tries the full quarter hours, so a place open for exactly one hour is found", () => {
    const plan = generateItinerary(
      constraints({ dayStartMinute: 9 * 60 + 7, dayDates: MONDAY }),
      [
        clerigos({
          openingHours: "Mo-Su 10:00-11:00",
          visitDurationMinutes: 30,
        }),
      ]
    );

    expect(plan.days[0].stops[0]?.visitTime).toBe("10:00");
  });

  it("reads the hours of the weekday of each day", () => {
    const plan = generateItinerary(constraints({ dayDates: days(2) }), [
      clerigos({ openingHours: "Tu-Su 09:00-18:00" }),
    ]);

    expect(plan.days[0].stops).toEqual([]);
    expect(ids(plan.days[1].stops)).toEqual(["clerigos"]);
  });

  it("gives any time to a place whose hours are unknown or cannot be read", () => {
    for (const openingHours of ["", "Jan-Mar Mo-Fr 10:00-12:00"]) {
      expect(ids(visit(openingHours).days[0].stops)).toEqual(["clerigos"]);
    }
  });
});

// @covers US-E8-01 AC13 AC14
describe("generateItinerary: dinner, restaurants and bars (AC13, AC14)", () => {
  const day = constraints({ dayEndMinute: TWENTY_TWO });
  const sights = (count: number) =>
    Array.from({ length: count }, (_, n) =>
      place(`s${n}`, 41.15 + n * 0.0001, -8.611, { averageRating: 4 })
    );
  const eatery = (id: string, over: Partial<PlaceCandidate> = {}) =>
    place(id, 41.1505, -8.611, {
      category: "RESTAURANT",
      visitDurationMinutes: undefined,
      ...over,
    });
  const bar = (id: string, over: Partial<PlaceCandidate> = {}) =>
    place(id, 41.1506, -8.611, {
      category: "BAR",
      visitDurationMinutes: undefined,
      ...over,
    });

  it("has one lunch and one dinner at most, and no restaurant between sights", () => {
    const places = [
      ...sights(8),
      ...[1, 2, 3, 4, 5].map((n) => eatery(`r${n}`, { averageRating: 5 })),
    ];

    const stops = generateItinerary(day, places).days[0].stops;
    const meals = stops.filter((s) => s.place.category === "RESTAURANT");

    expect(meals).toHaveLength(2);
    expect(meals.filter((s) => s.isLunch)).toHaveLength(1);
    expect(meals.filter((s) => s.isDinner)).toHaveLength(1);
  });

  it("starts the lunch inside the lunch window and the dinner inside the dinner window", () => {
    const stops = generateItinerary(day, [
      ...sights(6),
      eatery("a"),
      eatery("b"),
    ]).days[0].stops;
    const lunch = stops.find((s) => s.isLunch);
    const dinner = stops.find((s) => s.isDinner);

    expect(lunch!.startMinute).toBeGreaterThanOrEqual(LUNCH_START);
    expect(lunch!.startMinute).toBeLessThanOrEqual(LUNCH_END);
    expect(dinner!.startMinute).toBeGreaterThanOrEqual(DINNER_START);
    expect(dinner!.startMinute).toBeLessThanOrEqual(DINNER_END);
  });

  it("keeps the evening for the dinner even when there are sights enough to fill the day", () => {
    const stops = generateItinerary(day, [
      ...sights(30),
      eatery("a"),
      eatery("b"),
    ]).days[0].stops;

    expect(stops.filter((s) => s.isDinner)).toHaveLength(1);
  });

  it("has no dinner when the dinner would end after the end of the day", () => {
    const stops = generateItinerary(constraints({ dayEndMinute: TWENTY }), [
      ...sights(6),
      eatery("a"),
      eatery("b"),
    ]).days[0].stops;

    expect(stops.filter((s) => s.isDinner)).toHaveLength(0);
    expect(stops.filter((s) => s.place.category === "RESTAURANT")).toHaveLength(
      1
    );
  });

  it("leaves out a wishlist restaurant that fits neither the lunch nor the dinner", () => {
    const wishlist = ["w1", "w2", "w3"].map((id) =>
      eatery(id, { isWishlist: true })
    );
    const result = generateItinerary(day, [...sights(6), ...wishlist]);

    const planned = ids(result.days[0].stops).filter((id) =>
      id.startsWith("w")
    );
    expect(planned).toHaveLength(2);
    expect(
      result.excludedPlaces.map((p) => p.id).filter((id) => id.startsWith("w"))
    ).toHaveLength(1);
  });

  it("never starts a bar before 17:00, even when it is the only place", () => {
    const stops = generateItinerary(day, [bar("b")]).days[0].stops;

    expect(stops).toHaveLength(1);
    expect(stops[0].startMinute).toBe(BAR_START);
  });

  it("puts the bars of a day after 17:00, as many as fit, and the sights before them", () => {
    const stops = generateItinerary(constraints({ dayEndMinute: 23 * 60 }), [
      ...sights(4),
      bar("b1"),
      bar("b2"),
    ]).days[0].stops;
    const bars = stops.filter((s) => s.place.category === "BAR");

    expect(bars).toHaveLength(2);
    for (const b of bars)
      expect(b.startMinute).toBeGreaterThanOrEqual(BAR_START);
  });

  it("leaves out a wishlist bar when the day ends before it could start and finish", () => {
    const result = generateItinerary(
      constraints({ dayEndMinute: 17 * 60 + 30 }),
      [...sights(3), bar("wb", { isWishlist: true })]
    );

    expect(result.excludedPlaces.map((p) => p.id)).toContain("wb");
    expect(ids(result.days[0].stops)).not.toContain("wb");
  });

  it("uses the visit minutes of the categories", () => {
    expect(VISIT_MINUTES).toEqual({
      RESTAURANT: 90,
      MUSEUM: 90,
      MONUMENT: 60,
      PARK: 60,
      BAR: 60,
      CAFE: 45,
      OTHER: 45,
    });
  });
});

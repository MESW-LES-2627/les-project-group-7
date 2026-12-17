import { describe, expect, it } from "vitest";
import type { GenerationCandidate } from "@/domain/itinerary/generation-plan";
import { runGenerator } from "./run-generator";

function place(
  id: string,
  overrides: Partial<GenerationCandidate> = {}
): GenerationCandidate {
  return {
    id,
    name: id,
    latitude: 41.15,
    longitude: -8.62,
    category: "MUSEUM",
    priceLevel: null,
    averageRating: 4,
    reviewCount: 10,
    isWishlist: false,
    openingHours: null,
    ...overrides,
  };
}

const request = {
  dayDates: [new Date("2026-12-14T00:00:00Z")],
  budgetLevel: "€€",
  dayStart: "09:00",
  dayEnd: "20:00",
};

// @covers US-E8-01 AC1
describe("runGenerator", () => {
  it("starts the day at the start hour and gives each stop the time its visit starts", () => {
    const days = runGenerator(request, [place("a"), place("b")]);

    expect(days).toHaveLength(1);
    expect(days[0].stops.map((stop) => stop.visitTime)).toEqual([
      "09:00",
      expect.stringMatching(/^1\d:\d\d$/),
    ]);
  });

  // @covers US-E8-01 AC6
  it("gives a place that opens after the start of the day the time it opens, from its opening hours", () => {
    const days = runGenerator(request, [
      place("opens-later", { openingHours: "Mo-Su 09:30-18:00" }),
    ]);

    expect(days[0].stops.map((stop) => stop.visitTime)).toEqual(["09:30"]);
  });

  it("starts with the wishlist, then the best weighted rating", () => {
    const days = runGenerator(request, [
      place("one-review", { averageRating: 5, reviewCount: 1 }),
      place("many-reviews", { averageRating: 4.7, reviewCount: 20 }),
      place("wish", { isWishlist: true, averageRating: null, reviewCount: 0 }),
    ]);

    expect(days[0].stops[0].placeId).toBe("wish");
    expect(days[0].stops[1].placeId).toBe("many-reviews");
  });

  it("gives the visit times of the plan: one lunch between 12:00 and 14:30, after the sights of the morning", () => {
    const days = runGenerator(request, [
      place("m1", { category: "MUSEUM" }),
      place("m2", { category: "MONUMENT" }),
      place("m3", { category: "PARK" }),
      place("food", { category: "RESTAURANT" }),
      place("m4", { category: "MUSEUM" }),
    ]);

    const stops = days[0].stops;
    const lunch = stops.find((stop) => stop.placeId === "food");
    const time = lunch?.visitTime ?? "";
    expect(time >= "12:00" && time <= "14:30").toBe(true);
    expect(stops.filter((stop) => stop.placeId === "food")).toHaveLength(1);
  });

  it("plans no stop after the end of the day", () => {
    const days = runGenerator(
      { ...request, dayStart: "09:00", dayEnd: "10:00" },
      Array.from({ length: 6 }, (_, i) => place(`p${i}`))
    );

    expect(days[0].stops.length).toBeLessThanOrEqual(1);
  });

  it("gives one planned day for each day of the trip", () => {
    const days = runGenerator(
      {
        ...request,
        dayDates: [14, 15, 16].map((d) => new Date(`2026-12-${d}T00:00:00Z`)),
      },
      [place("a")]
    );

    expect(days.map((day) => day.dayNumber)).toEqual([1, 2, 3]);
  });
});

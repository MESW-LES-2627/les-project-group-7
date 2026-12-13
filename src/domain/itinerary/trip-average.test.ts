import { describe, expect, it } from "vitest";
import { calculateTripAverage } from "./trip-average";
import { BUDGET_LEVELS } from "./itinerary-settings";

// @covers US-E6-02 AC1 AC2 AC3 AC4 AC6
describe("calculateTripAverage", () => {
  it("calculates the average price across all trip stops", () => {
    const result = calculateTripAverage([
      { priceLevel: "FREE" },
      { priceLevel: "€" },
      { priceLevel: "€€" },
      { priceLevel: "€€€" },
    ]);

    expect(result).toEqual({
      averageCostPoints: 1.5,
      knownPriceCount: 4,
      unknownPriceCount: 0,
      isOverBudget: false,
    });
  });

  it("excludes unknown prices without treating them as free", () => {
    const result = calculateTripAverage([
      { priceLevel: "FREE" },
      { priceLevel: null },
      { priceLevel: "€€" },
      { priceLevel: undefined },
    ]);

    expect(result.averageCostPoints).toBe(1);
    expect(result.knownPriceCount).toBe(2);
    expect(result.unknownPriceCount).toBe(2);
  });

  it("treats invalid price levels as unknown", () => {
    const result = calculateTripAverage([
      { priceLevel: "€€€" },
      { priceLevel: "INVALID" },
      { priceLevel: "" },
    ]);

    expect(result.averageCostPoints).toBe(3);
    expect(result.knownPriceCount).toBe(1);
    expect(result.unknownPriceCount).toBe(2);
  });

  it("returns an unknown average when all prices are unknown", () => {
    const result = calculateTripAverage(
      [{ priceLevel: null }, { priceLevel: undefined }],
      "€"
    );

    expect(result.averageCostPoints).toBeNull();
    expect(result.knownPriceCount).toBe(0);
    expect(result.unknownPriceCount).toBe(2);
    expect(result.isOverBudget).toBe(false);
  });

  it("handles a trip with no stops", () => {
    expect(calculateTripAverage([], "€")).toEqual({
      averageCostPoints: null,
      knownPriceCount: 0,
      unknownPriceCount: 0,
      isOverBudget: false,
    });
  });

  it("warns when the average exceeds the trip budget", () => {
    const result = calculateTripAverage(
      [{ priceLevel: "€€" }, { priceLevel: "€€€" }],
      "€"
    );

    expect(result.averageCostPoints).toBe(2.5);
    expect(result.isOverBudget).toBe(true);
  });

  it("does not warn when the average equals the budget", () => {
    const result = calculateTripAverage(
      [{ priceLevel: "€" }, { priceLevel: "€€€" }],
      "€€"
    );

    expect(result.averageCostPoints).toBe(2);
    expect(result.isOverBudget).toBe(false);
  });

  it("does not warn when the average is below the budget", () => {
    const result = calculateTripAverage(
      [{ priceLevel: "FREE" }, { priceLevel: "€" }],
      "€€"
    );

    expect(result.isOverBudget).toBe(false);
  });

  it("does not warn when no budget is defined", () => {
    const result = calculateTripAverage([
      { priceLevel: "€€€" },
      { priceLevel: "€€€" },
    ]);

    expect(result.averageCostPoints).toBe(3);
    expect(result.isOverBudget).toBe(false);
  });

  it("does not warn for unknown prices even with a budget", () => {
    const result = calculateTripAverage([{ priceLevel: null }], "€");

    expect(result.averageCostPoints).toBeNull();
    expect(result.isOverBudget).toBe(false);
  });

  it("warns when the exact average is above the budget even if the rounded one equals it", () => {
    const stops = [
      ...Array.from({ length: 19 }, () => ({ priceLevel: "€€" })),
      { priceLevel: "€€€" },
    ];

    const result = calculateTripAverage(stops, "€€");

    // 41 / 20 = 2.05 is shown as 2, but it is above €€
    expect(result.averageCostPoints).toBe(2);
    expect(result.isOverBudget).toBe(true);
  });

  it("does not warn for a value that is not a budget level", () => {
    const stops = [{ priceLevel: "€" }, { priceLevel: "€€€" }];

    for (const notABudget of ["FREE", "INVALID", ""]) {
      // @ts-expect-error a budget level is only €, €€ or €€€
      expect(calculateTripAverage(stops, notABudget).isOverBudget).toBe(false);
    }
  });
});

describe("the budget levels", () => {
  it("are the ones the settings API accepts: a stop at the budget is never over it", () => {
    for (const level of BUDGET_LEVELS) {
      expect(
        calculateTripAverage([{ priceLevel: level }], level)
      ).toMatchObject({ isOverBudget: false });
    }
  });
});

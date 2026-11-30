import {
  calculateAverageCostPoints,
  COST_POINTS,
  isPriceLevel,
} from "../reviews/rating";

/** A trip budget is €, €€ or €€€ (US-E4-01); FREE is a price, never a budget. */
const BUDGET_LEVELS = ["€", "€€", "€€€"] as const;

export type BudgetLevel = (typeof BUDGET_LEVELS)[number];

export function isBudgetLevel(value: unknown): value is BudgetLevel {
  return (
    typeof value === "string" &&
    (BUDGET_LEVELS as readonly string[]).includes(value)
  );
}

export interface TripAverageStop {
  priceLevel?: string | null;
}

export interface TripAverageResult {
  averageCostPoints: number | null;
  knownPriceCount: number;
  unknownPriceCount: number;
  isOverBudget: boolean;
}

/**
 * Calculates the average cost of all stops in a trip.
 *
 * Unknown prices are excluded from the average.
 * If no stops have a known price, the average is null.
 *
 * A budget warning is only produced when both the average
 * and a valid budget level are available. It compares the exact
 * average, not the rounded one shown to the user, so 2.05 is above €€.
 */
export function calculateTripAverage(
  stops: readonly TripAverageStop[],
  budgetLevel?: BudgetLevel | null
): TripAverageResult {
  let knownPriceCount = 0;
  let unknownPriceCount = 0;
  let knownPointsSum = 0;

  for (const stop of stops) {
    if (isPriceLevel(stop.priceLevel)) {
      knownPriceCount++;
      knownPointsSum += COST_POINTS[stop.priceLevel];
    } else {
      unknownPriceCount++;
    }
  }

  const averageCostPoints = calculateAverageCostPoints(stops);

  // Sum against budget × count: integers only, no rounding involved.
  const isOverBudget =
    knownPriceCount > 0 &&
    isBudgetLevel(budgetLevel) &&
    knownPointsSum > COST_POINTS[budgetLevel] * knownPriceCount;

  return {
    averageCostPoints,
    knownPriceCount,
    unknownPriceCount,
    isOverBudget,
  };
}

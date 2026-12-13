import { describe, it, expect } from "vitest";
import {
  budgetTier,
  FITS_BUDGET,
  OVER_BUDGET,
  rankPlaces,
  WISHLIST,
  type SelectablePlace,
} from "./place-selection";

// 10 reviews each by default: with the same count, the weighted rating keeps the order of the averages
const place = (
  id: string,
  priceLevel: string | null,
  averageRating: number | null,
  isWishlist = false,
  reviewCount = 10
): SelectablePlace => ({
  id,
  priceLevel,
  averageRating,
  reviewCount,
  isWishlist,
});

const ids = (places: SelectablePlace[]) => places.map((p) => p.id);

describe("rankPlaces", () => {
  it("puts the wishlist first, then the best rated, and a place with no rating last", () => {
    const result = rankPlaces([
      place("unrated", "€", null),
      place("good", "€", 4),
      place("wish", "€€€", 1, true),
      place("best", "€", 5),
    ]);

    expect(ids(result)).toEqual(["wish", "best", "good", "unrated"]);
  });

  it("ranks by the weighted rating of ADR-008: one review of 5 does not beat 4.7 from 20 reviews", () => {
    const result = rankPlaces([
      place("one-review", "€", 5, false, 1),
      place("many-reviews", "€", 4.7, false, 20),
    ]);

    expect(ids(result)).toEqual(["many-reviews", "one-review"]);
  });

  it("breaks ties on id by code unit, the same on every machine and locale", () => {
    // localeCompare would put "a" before "B"; by code unit "B" (66) comes before "a" (97)
    const result = rankPlaces([place("a", "€", 4), place("B", "€", 4)]);

    expect(ids(result)).toEqual(["B", "a"]);
  });

  it("gives the same order for the same places in another order", () => {
    const places = [
      place("a", "€", 4),
      place("b", "€€", 4),
      place("c", null, null),
      place("w", "€€€", 1, true),
    ];

    expect(ids(rankPlaces([...places].reverse()))).toEqual(
      ids(rankPlaces(places))
    );
  });

  it("does not change the input", () => {
    const places = [place("b", "€", 1), place("a", "€", 5)];
    rankPlaces(places);

    expect(ids(places)).toEqual(["b", "a"]);
  });
});

describe("budgetTier (US-E8-01 AC3, AC4)", () => {
  it("keeps a wishlist place in its own tier, even above the budget", () => {
    expect(budgetTier(place("w", "€€€", 1, true), [], "€")).toBe(WISHLIST);
  });

  it("says a place fits when the trip average stays at or under the level", () => {
    // 1 + 3 = 4 points over 2 stops: exactly €€
    expect(budgetTier(place("x", "€€€", 5), [place("a", "€", 5)], "€€")).toBe(
      FITS_BUDGET
    );
  });

  it("says a place is over when it would push the trip average above the level", () => {
    // 2 + 3 = 5 points over 2 stops: 2.5, above €€
    expect(budgetTier(place("x", "€€€", 5), [place("a", "€€", 5)], "€€")).toBe(
      OVER_BUDGET
    );
  });

  it("counts what the trip already has, wishlist included", () => {
    const x = place("x", "€€€", 5);

    // Next to a free place the average is 1.5, under €€; next to a €€€ wishlist place it is 3
    expect(budgetTier(x, [place("a", "FREE", 5)], "€€")).toBe(FITS_BUDGET);
    expect(budgetTier(x, [place("w", "€€€", 1, true)], "€€")).toBe(OVER_BUDGET);
  });

  it("says a place at or under the level fits even when the wishlist already put the trip above it", () => {
    // [€€€, €] averages 2, above €, but the € place pulls the average down, not up
    expect(
      budgetTier(place("x", "€", 5), [place("w", "€€€", 1, true)], "€")
    ).toBe(FITS_BUDGET);
  });

  it("treats an unknown price as always fitting", () => {
    expect(budgetTier(place("x", null, 5), [place("a", "€€€", 5)], "€")).toBe(
      FITS_BUDGET
    );
  });
});

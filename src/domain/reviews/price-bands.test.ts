import { describe, expect, it } from "vitest";
import { PRICE_LEVELS } from "./rating";
import {
  formatEuroAmount,
  formatPrice,
  formatPriceDisplay,
  PRICE_BANDS,
  priceBandOf,
} from "./price-bands";

describe("price bands", () => {
  it("has one band for every price level, related by id", () => {
    expect(Object.keys(PRICE_BANDS).sort()).toEqual([...PRICE_LEVELS].sort());
    for (const level of PRICE_LEVELS) {
      expect(priceBandOf(level)?.id).toBe(level);
    }
  });

  it("does not invent a band for an unknown level", () => {
    expect(priceBandOf(null)).toBeNull();
    expect(priceBandOf("cheap")).toBeNull();
    expect(priceBandOf("constructor")).toBeNull();
    expect(priceBandOf("toString")).toBeNull();
  });
});

describe("formatPrice", () => {
  it("shows icon and a single amount together", () => {
    expect(formatPrice({ icon: "€€", amount: 25 })).toBe("€€ · €25");
    expect(formatEuroAmount(15)).toBe("€15");
  });

  it("shows icon and a typical range together", () => {
    expect(formatPrice({ icon: "€", minAmount: 1, maxAmount: 15 })).toBe(
      "€ · €1–15"
    );
    expect(formatPrice({ icon: "€€€", minAmount: 41, maxAmount: null })).toBe(
      "€€€ · €41+"
    );
  });

  it("leaves out the missing part", () => {
    expect(formatPrice({ amount: 12 })).toBe("€12");
    expect(formatPrice({ icon: "€€" })).toBe("€€");
    expect(formatPrice({})).toBe("");
  });
});

describe("formatPriceDisplay", () => {
  it("shows Free, ranges with icons, and unknown", () => {
    expect(formatPriceDisplay("FREE")).toBe("Free");
    expect(formatPriceDisplay("€")).toBe("€ · €1–15");
    expect(formatPriceDisplay("€€")).toBe("€€ · €16–40");
    expect(formatPriceDisplay("€€€")).toBe("€€€ · €41+");
    expect(formatPriceDisplay(null)).toBe("Price unknown");
    expect(formatPriceDisplay("constructor")).toBe("Price unknown");
  });
});

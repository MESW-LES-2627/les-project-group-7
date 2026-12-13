import { describe, it, expect } from "vitest";
import { OPEN_PIN_WINDOW_MS, opensNow } from "./open-pin";

// @covers US-B5-01 AC3
describe("opensNow: the pin of a place asked from the ranking opens its popup (#187)", () => {
  const request = { placeId: "p1", at: 10_000 };

  it("opens the pin of the place asked for, right after the map arrives", () => {
    expect(opensNow(request, "p1", 10_900)).toBe(true);
  });

  it("does not open the pins of other places", () => {
    expect(opensNow(request, "p2", 10_900)).toBe(false);
  });

  it("does not open when nothing was asked", () => {
    expect(opensNow(null, "p1", 10_900)).toBe(false);
    expect(opensNow(undefined, "p1", 10_900)).toBe(false);
  });

  it("does not open a pin that shows again long after the click (panning back to it)", () => {
    expect(opensNow(request, "p1", 10_000 + OPEN_PIN_WINDOW_MS + 1)).toBe(
      false
    );
  });
});

import { describe, it, expect } from "vitest";
import { PlaceCategory } from "@prisma/client";
import {
  parseDurationMinutes,
  defaultDurationMinutes,
  DURATION_ERROR,
  MIN_DURATION_MINUTES,
  MAX_DURATION_MINUTES,
  DURATION_STEP_MINUTES,
} from "./duration";

// @covers US-E4-01 AC20
describe("parseDurationMinutes", () => {
  it("means no duration for null and undefined", () => {
    expect(parseDurationMinutes(null)).toEqual({ ok: true, value: null });
    expect(parseDurationMinutes(undefined)).toEqual({ ok: true, value: null });
  });

  it("accepts whole steps of 15 minutes from 15 to 720", () => {
    for (const value of [15, 45, 60, 720]) {
      expect(parseDurationMinutes(value)).toEqual({ ok: true, value });
    }
  });

  it("refuses a value outside the range, off the step or not a whole number", () => {
    for (const value of [0, 10, 20, 721, 735, -15, 1.5, NaN, Infinity]) {
      expect(parseDurationMinutes(value)).toEqual({
        ok: false,
        error: DURATION_ERROR,
      });
    }
  });

  it("refuses a value that is not a number", () => {
    for (const value of ["60", "", true, {}, []]) {
      expect(parseDurationMinutes(value)).toEqual({
        ok: false,
        error: DURATION_ERROR,
      });
    }
  });
});

describe("defaultDurationMinutes", () => {
  it("is a valid duration for every category and for an unknown one", () => {
    for (const category of [...Object.values(PlaceCategory), "UNKNOWN", ""]) {
      const minutes = defaultDurationMinutes(category);
      expect(minutes % DURATION_STEP_MINUTES).toBe(0);
      expect(minutes).toBeGreaterThanOrEqual(MIN_DURATION_MINUTES);
      expect(minutes).toBeLessThanOrEqual(MAX_DURATION_MINUTES);
    }
  });

  it("is longer for a museum than for a cafe", () => {
    expect(defaultDurationMinutes("MUSEUM")).toBeGreaterThan(
      defaultDurationMinutes("CAFE")
    );
  });
});

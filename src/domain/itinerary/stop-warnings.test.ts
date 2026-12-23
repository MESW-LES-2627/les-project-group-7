import { describe, expect, it } from "vitest";
import type { EditorStop } from "./itinerary-editor";
import { stopWarnings } from "./stop-warnings";

const MONDAY = "2026-12-21";

function stop(
  visitTime: string | null,
  durationMinutes: number | null,
  openingHours: string | null = "Mo-Su 07:30-21:00",
  category = "PARK"
) {
  return {
    id: "s1",
    dayId: "d1",
    position: 1,
    visitTime,
    durationMinutes,
    place: { id: "p1", name: "Tuileries Garden", category, openingHours },
  } as EditorStop;
}

const warningsOf = (
  s: EditorStop,
  dayStart: string | null = "09:00",
  dayEnd: string | null = "20:00"
) => stopWarnings(s, MONDAY, dayStart, dayEnd);

describe("stopWarnings: the whole visit counts, not only its start (#252)", () => {
  it("warns twice when the visit starts inside both limits and ends outside them", () => {
    expect(warningsOf(stop("18:08", 240))).toEqual({
      opening: "outside",
      outsidePersonalHours: true,
    });
  });

  it("warns only about the preferred hours when the place is still open at the end", () => {
    expect(warningsOf(stop("19:00", 90))).toEqual({
      opening: "inside",
      outsidePersonalHours: true,
    });
  });

  it("does not warn when the visit ends exactly at the closing time and at the end of the day", () => {
    expect(warningsOf(stop("20:00", 60), null, "21:00")).toEqual({
      opening: "inside",
      outsidePersonalHours: false,
    });
  });

  it("warns when the visit ends one minute after both", () => {
    expect(warningsOf(stop("20:01", 60), null, "21:00")).toEqual({
      opening: "outside",
      outsidePersonalHours: true,
    });
  });

  it("uses the default duration of the category when the stop has none", () => {
    // A museum takes 90 minutes, a park 60
    const until18 = "Mo-Su 09:00-18:00";
    expect(warningsOf(stop("17:00", null, until18, "MUSEUM")).opening).toBe(
      "outside"
    );
    expect(warningsOf(stop("17:00", null, until18, "PARK")).opening).toBe(
      "inside"
    );
  });

  it("sees a break in the middle of the visit", () => {
    const lunchBreak = "Mo-Su 09:00-12:30,13:00-18:00";
    expect(warningsOf(stop("12:00", 120, lunchBreak)).opening).toBe("outside");
  });

  it("cuts the visit at midnight, like the block of the timetable", () => {
    expect(
      warningsOf(stop("23:30", 60, "Mo-Su 18:00-24:00"), null, "23:59")
    ).toEqual({ opening: "inside", outsidePersonalHours: false });
  });

  it("still warns when the visit starts too early", () => {
    expect(warningsOf(stop("07:00", 60))).toEqual({
      opening: "outside",
      outsidePersonalHours: true,
    });
  });

  it("never warns about unknown hours, a limit that is not set or a stop without a time", () => {
    expect(warningsOf(stop("18:08", 240, null), "09:00", null)).toEqual({
      opening: "unknown",
      outsidePersonalHours: false,
    });
    expect(warningsOf(stop(null, 240))).toEqual({
      opening: null,
      outsidePersonalHours: false,
    });
  });
});

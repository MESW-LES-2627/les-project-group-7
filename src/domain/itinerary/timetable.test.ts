import { describe, expect, it } from "vitest";
import type { EditorStop } from "./itinerary-editor";
import {
  durationAfterResize,
  hourRange,
  layoutDay,
  minutesToTime,
  snapMinutes,
  timeAfterDrag,
  timeToMinutes,
} from "./timetable";

function stop(
  id: string,
  visitTime: string | null,
  durationMinutes: number | null = 60,
  position = 0,
  category = "MUSEUM"
): EditorStop {
  return {
    id,
    dayId: "d1",
    placeId: `p-${id}`,
    position,
    visitTime,
    durationMinutes,
    place: {
      id: `p-${id}`,
      name: id,
      category,
      address: "",
      latitude: 0,
      longitude: 0,
      priceLevel: null,
      openingHours: null,
    },
  };
}

describe("time helpers", () => {
  it("converts between HH:mm and minutes", () => {
    expect(timeToMinutes("10:30")).toBe(630);
    expect(minutesToTime(630)).toBe("10:30");
  });

  it("clamps to 00:00..23:45, never 24:00", () => {
    expect(minutesToTime(-20)).toBe("00:00");
    expect(minutesToTime(1440)).toBe("23:45");
    expect(minutesToTime(snapMinutes(1439))).toBe("23:45");
  });

  it("snaps to 15 minutes", () => {
    expect(snapMinutes(637)).toBe(630);
    expect(snapMinutes(638)).toBe(645);
  });
});

describe("layoutDay", () => {
  it("gives two stops at the same time lanes 0 and 1 of 2", () => {
    const { blocks } = layoutDay([
      stop("a", "10:00"),
      stop("b", "10:00", 60, 1),
    ]);
    expect(blocks.map((b) => [b.stopId, b.lane, b.lanes])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
    ]);
  });

  it("overlaps 10:00 (60 min) with 10:30 but not with 11:00", () => {
    const { blocks } = layoutDay([
      stop("a", "10:00"),
      stop("b", "10:30", 60, 1),
      stop("c", "11:00", 60, 2),
    ]);
    const byId = Object.fromEntries(blocks.map((b) => [b.stopId, b]));
    expect([byId.a.lane, byId.b.lane]).toEqual([0, 1]);
    expect(byId.a.lanes).toBe(2);
    expect(byId.b.lanes).toBe(2);
    // c starts when a ends, but b is still running: c joins the group in lane 0
    expect(byId.c.lane).toBe(0);
    expect(byId.c.lanes).toBe(2);
  });

  it("does not group stops that only touch", () => {
    const { blocks } = layoutDay([
      stop("a", "10:00"),
      stop("c", "11:00", 60, 1),
    ]);
    expect(blocks.map((b) => [b.lane, b.lanes])).toEqual([
      [0, 1],
      [0, 1],
    ]);
  });

  it("puts a stop without a time in withoutTime, in position order", () => {
    const { blocks, withoutTime } = layoutDay([
      stop("x", null, null, 2),
      stop("a", "10:00", 60, 0),
      stop("y", null, null, 1),
    ]);
    expect(blocks.map((b) => b.stopId)).toEqual(["a"]);
    expect(withoutTime.map((s) => s.id)).toEqual(["y", "x"]);
  });

  it("uses the default duration of the category when none is set", () => {
    const { blocks } = layoutDay([stop("a", "10:00", null, 0, "RESTAURANT")]);
    expect(blocks[0].durationMinutes).toBe(90);
    expect(blocks[0].startMinutes).toBe(600);
  });
});

describe("hourRange", () => {
  const limits = { start: "09:00", end: "23:00" };

  it("follows the limits when the stops are inside", () => {
    expect(hourRange([stop("a", "10:00")], limits)).toEqual({
      startHour: 9,
      endHour: 23,
    });
  });

  it("starts earlier for a stop before the start limit", () => {
    expect(hourRange([stop("a", "07:30")], limits).startHour).toBe(7);
  });

  it("extends the end for a stop that ends after the end limit", () => {
    expect(hourRange([stop("a", "22:30", 90)], limits).endHour).toBe(24);
  });
});

describe("hourRange edge cases", () => {
  it("reads an end limit of 00:00 as the end of the day", () => {
    expect(hourRange([], { start: "09:00", end: "00:00" })).toEqual({
      startHour: 9,
      endHour: 24,
    });
  });

  it("keeps a valid range when the start limit is after the end limit", () => {
    const range = hourRange([], { start: "20:00", end: "10:00" });
    expect(range.endHour).toBeGreaterThan(range.startHour);
  });

  it("returns the hours of the limits without stops", () => {
    expect(hourRange([], { start: "09:00", end: "18:00" })).toEqual({
      startHour: 9,
      endHour: 18,
    });
  });

  it("rounds an end limit of 23:30 up to 24", () => {
    expect(hourRange([], { start: "09:00", end: "23:30" }).endHour).toBe(24);
  });

  it("extends both sides for stops outside the limits", () => {
    const range = hourRange(
      [stop("a", "07:30", 60, 0), stop("b", "21:30", 120, 1)],
      { start: "09:00", end: "20:00" }
    );
    expect(range).toEqual({ startHour: 7, endHour: 24 });
  });
});

describe("drag and resize with a bad scale", () => {
  it.each([0, -2, NaN])(
    "leaves the time and duration alone for %s px/min",
    (scale) => {
      expect(timeAfterDrag(607, 50, scale)).toBe("10:00");
      expect(durationAfterResize(60, 50, scale)).toBe(60);
    }
  );
});

describe("drag and resize", () => {
  it("snaps a drag", () => {
    expect(timeAfterDrag(600, 37, 1)).toBe("10:30");
    expect(timeAfterDrag(600, 74, 2)).toBe("10:30");
  });

  it("clamps a drag inside the day", () => {
    expect(timeAfterDrag(10, -500, 1)).toBe("00:00");
    expect(timeAfterDrag(1400, 500, 1)).toBe("23:45");
  });

  it("snaps and clamps a resize to 15..720", () => {
    expect(durationAfterResize(60, 20, 1)).toBe(75);
    expect(durationAfterResize(60, -500, 1)).toBe(15);
    expect(durationAfterResize(60, 5000, 1)).toBe(720);
  });
});

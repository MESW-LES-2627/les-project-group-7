import { describe, expect, it } from "vitest";
import type { EditorStop } from "./itinerary-editor";
import {
  dropTarget,
  durationAfterResize,
  hourRange,
  layoutDay,
  minutesToTime,
  snapMinutes,
  stopNumbers,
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

// @covers US-E4-01 AC14 AC15 AC16 AC18 AC19 AC20 AC27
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

describe("dropTarget: what a drop does", () => {
  // the grid starts at 09:00 and its top edge is at 100px; 1.5px a minute
  const grid = { kind: "grid", dayId: "d1", top: 100 } as const;
  const drop = (
    stop: { dayId: string; visitTime: string | null },
    over: Parameters<typeof dropTarget>[0]["over"],
    blockTop: number
  ) => dropTarget({ stop, over, blockTop, startHour: 9, pxPerMinute: 1.5 });

  it("gives the time of the top edge of the block, snapped to 15 minutes", () => {
    // 100 + 60 min * 1.5 = 190 is 10:00; 8px more is 5 minutes, which snaps back
    expect(drop({ dayId: "d1", visitTime: "09:00" }, grid, 198)).toEqual({
      dayId: "d1",
      visitTime: "10:00",
      changed: true,
    });
    // 13px more is 8.7 minutes, which snaps up to 15
    expect(drop({ dayId: "d1", visitTime: "09:00" }, grid, 203)).toMatchObject({
      visitTime: "10:15",
    });
  });

  it("says nothing changed when the stop lands on the time and day it has", () => {
    expect(drop({ dayId: "d1", visitTime: "10:00" }, grid, 190)).toMatchObject({
      visitTime: "10:00",
      changed: false,
    });
  });

  it("takes the day of the column it is over", () => {
    const over = { ...grid, dayId: "d2" };
    expect(drop({ dayId: "d1", visitTime: "10:00" }, over, 190)).toEqual({
      dayId: "d2",
      visitTime: "10:00",
      changed: true,
    });
  });

  it("keeps the time of a stop that is not on a 15-minute slot when it barely moves", () => {
    // 10:07 is at 100 + 67 * 1.5 = 200.5; the block button sits a pixel lower
    const stop = { dayId: "d1", visitTime: "10:07" };
    for (const top of [200.5, 201.5, 204.5, 197]) {
      expect(drop(stop, grid, top)).toEqual({
        dayId: "d1",
        visitTime: "10:07",
        changed: false,
      });
    }
  });

  it("snaps a stop on a odd time once it moved a step or more, from where it was dropped", () => {
    const stop = { dayId: "d1", visitTime: "10:07" };
    // one full step (22.5 px) down is 10:22, which snaps to 10:15
    expect(drop(stop, grid, 223)).toEqual({
      dayId: "d1",
      visitTime: "10:15",
      changed: true,
    });
  });

  it("still changes the day of a stop on an odd time, at its time snapped", () => {
    expect(
      drop({ dayId: "d1", visitTime: "10:07" }, { ...grid, dayId: "d2" }, 200.5)
    ).toMatchObject({ dayId: "d2", visitTime: "10:00", changed: true });
  });

  it("gives a time to a stop that had none", () => {
    expect(drop({ dayId: "d1", visitTime: null }, grid, 235)).toEqual({
      dayId: "d1",
      visitTime: "10:30",
      changed: true,
    });
  });

  it("does not go above the first hour of the grid, nor past the last slot of the day", () => {
    expect(drop({ dayId: "d1", visitTime: "10:00" }, grid, 20)).toMatchObject({
      visitTime: "09:00",
    });
    expect(drop({ dayId: "d1", visitTime: "10:00" }, grid, 5000)).toMatchObject(
      { visitTime: "23:45" }
    );
  });

  it("drops on Without a time as no time, and a stop that has none does not change", () => {
    const tray = { kind: "without", dayId: "d1" } as const;
    expect(drop({ dayId: "d1", visitTime: "10:00" }, tray, 0)).toEqual({
      dayId: "d1",
      visitTime: null,
      changed: true,
    });
    expect(drop({ dayId: "d1", visitTime: null }, tray, 0)).toMatchObject({
      changed: false,
    });
  });

  it("gives nothing when the block is over no day", () => {
    expect(drop({ dayId: "d1", visitTime: "10:00" }, null, 190)).toBeNull();
  });
});

describe("stopNumbers: the order of the stops of a day, as on the timetable", () => {
  it("numbers timed stops by time, then the stops without a time by position, from 1", () => {
    const numbers = stopNumbers([
      stop("late", "15:00", 60, 1),
      stop("none2", null, null, 5),
      stop("early", "09:00", 60, 4),
      stop("none1", null, null, 2),
    ]);

    expect([...numbers]).toEqual([
      ["p-early", 1],
      ["p-late", 2],
      ["p-none1", 3],
      ["p-none2", 4],
    ]);
  });

  it("breaks a tie of times by position", () => {
    const numbers = stopNumbers([
      stop("second", "10:00", 60, 7),
      stop("first", "10:00", 60, 3),
    ]);

    expect([...numbers]).toEqual([
      ["p-first", 1],
      ["p-second", 2],
    ]);
  });

  it("gives nothing for a day without stops", () => {
    expect(stopNumbers([]).size).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import type { EditorStop } from "./itinerary-editor";
import { inverseOf, remapStopId, type UndoEntry } from "./undo-stack";

const stop = {
  id: "s1",
  dayId: "d1",
  placeId: "p1",
  position: 2,
  visitTime: "10:00",
  durationMinutes: 90,
  place: { id: "p1", name: "Sé" },
} as unknown as EditorStop;

// @covers US-E4-01 AC21
describe("inverseOf", () => {
  it("undoes an add with a DELETE", () => {
    expect(inverseOf({ kind: "add", stopId: "s1" })).toEqual({
      method: "DELETE",
      stopId: "s1",
    });
  });

  it("undoes a remove with a POST of the whole stop", () => {
    expect(inverseOf({ kind: "remove", stop })).toEqual({
      method: "POST",
      stop,
    });
  });

  it("undoes an edit with a PATCH of the day, time, duration and position before", () => {
    const before = {
      dayId: "d0",
      position: 1,
      visitTime: null,
      durationMinutes: 60,
    };
    expect(inverseOf({ kind: "edit", stopId: "s1", before })).toEqual({
      method: "PATCH",
      stopId: "s1",
      body: before,
    });
  });
});

describe("remapStopId", () => {
  it("rewrites the old id in every entry and leaves the others", () => {
    const other = { ...stop, id: "s2" };
    const before = {
      dayId: "d1",
      position: 1,
      visitTime: null,
      durationMinutes: null,
    };
    const stack: UndoEntry[] = [
      { kind: "add", stopId: "s1" },
      { kind: "remove", stop },
      { kind: "edit", stopId: "s1", before },
      { kind: "add", stopId: "s2" },
      { kind: "remove", stop: other },
      { kind: "edit", stopId: "s2", before },
    ];

    const snapshot = JSON.stringify(stack);
    const result = remapStopId(stack, "s1", "n1");
    expect(JSON.stringify(stack)).toBe(snapshot);
    expect(result).toEqual([
      { kind: "add", stopId: "n1" },
      { kind: "remove", stop: { ...stop, id: "n1" } },
      { kind: "edit", stopId: "n1", before },
      { kind: "add", stopId: "s2" },
      { kind: "remove", stop: other },
      { kind: "edit", stopId: "s2", before },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  cascadeBookmarkRemoval,
  decideAddListEntry,
  LIST_ENTRY_ERRORS,
  removePlaceFromList,
  type ListEntryRecord,
} from "./list-entries";

// @covers US-D2-02 AC1 AC2 AC3 AC4
describe("decideAddListEntry", () => {
  it("allows adding a bookmarked place that is not yet in the list (AC1)", () => {
    expect(
      decideAddListEntry({
        placeId: "place-1",
        isBookmarked: true,
        existingPlaceIds: ["place-2"],
      })
    ).toEqual({ ok: true });
  });

  it("refuses adding a place that is not bookmarked (AC4)", () => {
    expect(
      decideAddListEntry({
        placeId: "place-1",
        isBookmarked: false,
        existingPlaceIds: [],
      })
    ).toEqual({
      ok: false,
      reason: "NOT_BOOKMARKED",
      error: LIST_ENTRY_ERRORS.NOT_BOOKMARKED,
    });
  });

  it("refuses adding a place that is already in the list", () => {
    expect(
      decideAddListEntry({
        placeId: "place-1",
        isBookmarked: true,
        existingPlaceIds: ["place-1", "place-2"],
      })
    ).toEqual({
      ok: false,
      reason: "ALREADY_IN_LIST",
      error: LIST_ENTRY_ERRORS.ALREADY_IN_LIST,
    });
  });

  it("allows the same bookmarked place in a different list", () => {
    expect(
      decideAddListEntry({
        placeId: "place-1",
        isBookmarked: true,
        existingPlaceIds: [],
      })
    ).toEqual({ ok: true });
  });
});

describe("removePlaceFromList", () => {
  const entries: ListEntryRecord[] = [
    { listId: "list-1", placeId: "place-1" },
    { listId: "list-2", placeId: "place-1" },
    { listId: "list-1", placeId: "place-2" },
  ];

  it("removes the place from one list while keeping it in other lists (AC2)", () => {
    expect(removePlaceFromList(entries, "list-1", "place-1")).toEqual([
      { listId: "list-2", placeId: "place-1" },
      { listId: "list-1", placeId: "place-2" },
    ]);
  });

  it("leaves entries unchanged when the place is not in that list", () => {
    expect(removePlaceFromList(entries, "list-2", "place-2")).toEqual(entries);
  });
});

describe("cascadeBookmarkRemoval", () => {
  const entries: ListEntryRecord[] = [
    { listId: "u1-list-1", placeId: "place-1" },
    { listId: "u1-list-2", placeId: "place-1" },
    { listId: "u1-list-1", placeId: "place-2" },
    { listId: "u2-list-1", placeId: "place-1" },
  ];

  it("removes the place from all lists owned by the user (AC3)", () => {
    expect(
      cascadeBookmarkRemoval(entries, ["u1-list-1", "u1-list-2"], "place-1")
    ).toEqual([
      { listId: "u1-list-1", placeId: "place-2" },
      { listId: "u2-list-1", placeId: "place-1" },
    ]);
  });

  it("accepts a Set of owned list IDs and preserves other places and other users", () => {
    expect(
      cascadeBookmarkRemoval(
        entries,
        new Set(["u1-list-1", "u1-list-2"]),
        "place-1"
      )
    ).toEqual([
      { listId: "u1-list-1", placeId: "place-2" },
      { listId: "u2-list-1", placeId: "place-1" },
    ]);
  });
});

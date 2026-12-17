import { describe, expect, it } from "vitest";
import {
  initialSavedListsState,
  parseSavedList,
  parseSavedLists,
  savedListsReducer,
  type SavedList,
  type SavedListsState,
} from "./saved-lists";

const list = (id: string, name = `List ${id}`): SavedList => ({
  id,
  name,
  createdAt: "2026-12-16T10:00:00.000Z",
});

const ready = (lists: SavedList[]): SavedListsState => ({
  status: "ready",
  lists,
});

describe("parseSavedList", () => {
  it("reads a list of the API", () => {
    expect(parseSavedList(list("a"))).toEqual(list("a"));
  });

  it("keeps a list with no date", () => {
    expect(parseSavedList({ id: "a", name: "Cafés" })).toEqual({
      id: "a",
      name: "Cafés",
      createdAt: "",
    });
  });

  it.each([
    null,
    "a",
    [],
    { id: "a" },
    { name: "Cafés" },
    { id: 1, name: "x" },
  ])("is null for %j", (value) => {
    expect(parseSavedList(value)).toBeNull();
  });
});

describe("parseSavedLists", () => {
  it("skips the items that are not lists", () => {
    expect(parseSavedLists([list("a"), { id: 3 }, list("b")])).toEqual([
      list("a"),
      list("b"),
    ]);
  });

  it("is null when the body is not an array", () => {
    expect(parseSavedLists({ lists: [] })).toBeNull();
  });
});

describe("savedListsReducer", () => {
  it("starts loading with no lists", () => {
    expect(initialSavedListsState).toEqual({ status: "loading", lists: [] });
  });

  it("keeps the lists it has while loading again, and replaces them when loaded", () => {
    const loading = savedListsReducer(ready([list("a")]), { type: "load" });
    expect(loading).toEqual({ status: "loading", lists: [list("a")] });

    expect(
      savedListsReducer(loading, { type: "loaded", lists: [list("b")] })
    ).toEqual(ready([list("b")]));
  });

  it("keeps the message when loading fails", () => {
    expect(
      savedListsReducer(initialSavedListsState, {
        type: "load-failed",
        message: "No",
      })
    ).toEqual({ status: "error", lists: [], message: "No" });
  });

  it("puts a new list last, as the API orders them by creation (AC1)", () => {
    expect(
      savedListsReducer(ready([list("a")]), {
        type: "created",
        list: list("b"),
      }).lists
    ).toEqual([list("a"), list("b")]);
  });

  it("does not add the same list twice", () => {
    expect(
      savedListsReducer(ready([list("a"), list("b")]), {
        type: "created",
        list: list("a", "Again"),
      }).lists
    ).toEqual([list("b"), list("a", "Again")]);
  });

  it("shows the new name in the same place (AC2)", () => {
    expect(
      savedListsReducer(ready([list("a"), list("b"), list("c")]), {
        type: "renamed",
        list: list("b", "Renamed"),
      }).lists
    ).toEqual([list("a"), list("b", "Renamed"), list("c")]);
  });

  it("removes only the deleted list (AC3)", () => {
    expect(
      savedListsReducer(ready([list("a"), list("b")]), {
        type: "deleted",
        id: "a",
      }).lists
    ).toEqual([list("b")]);
  });
});

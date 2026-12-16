import { describe, expect, it } from "vitest";
import {
  entryKey,
  initialSavedListsState,
  listIdsWithPlace,
  parseListEntries,
  parseListEntry,
  parseSavedList,
  parseSavedLists,
  savedListsReducer,
  unbookmarkedPlaces,
  type ListEntry,
  type SavedList,
  type SavedListsState,
} from "./saved-lists";

const list = (id: string, name = `List ${id}`): SavedList => ({
  id,
  name,
  createdAt: "2026-12-16T10:00:00.000Z",
});

const entry = (listId: string, placeId: string): ListEntry => ({
  id: `${listId}-${placeId}`,
  listId,
  placeId,
  addedAt: "2026-12-16T10:00:00.000Z",
  place: {
    id: placeId,
    name: `Place ${placeId}`,
    category: "MUSEUM",
    address: null,
    averageRating: null,
    reviewCount: 0,
    priceLevel: null,
    city: null,
  },
});

const ready = (
  lists: SavedList[],
  entries: Record<string, ListEntry[]> = {},
  pending: string[] = []
): SavedListsState => ({
  ...initialSavedListsState,
  status: "ready",
  lists,
  entries: Object.fromEntries(
    Object.entries(entries).map(([listId, items]) => [
      listId,
      { status: "ready", entries: items },
    ])
  ),
  pending,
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

describe("parseListEntry", () => {
  it("reads a place of a list as the entries API answers it", () => {
    expect(
      parseListEntry({
        id: "e1",
        listId: "l1",
        placeId: "p1",
        addedAt: "2026-12-16T10:00:00.000Z",
        place: {
          id: "p1",
          name: "Livraria Lello",
          category: "SHOP",
          address: "Rua das Carmelitas 144",
          latitude: 41.1,
          longitude: -8.6,
          priceLevel: "MODERATE",
          averageRating: 4.5,
          reviewCount: 12,
          city: { id: "city-porto", name: "Porto", country: "Portugal" },
        },
      })
    ).toEqual({
      id: "e1",
      listId: "l1",
      placeId: "p1",
      addedAt: "2026-12-16T10:00:00.000Z",
      place: {
        id: "p1",
        name: "Livraria Lello",
        category: "SHOP",
        address: "Rua das Carmelitas 144",
        priceLevel: "MODERATE",
        averageRating: 4.5,
        reviewCount: 12,
        city: { id: "city-porto", name: "Porto", country: "Portugal" },
      },
    });
  });

  it("fills what is missing", () => {
    expect(
      parseListEntry({
        id: "e1",
        listId: "l1",
        placeId: "p1",
        place: { name: "Lello", city: { name: "Porto" } },
      })
    ).toEqual({
      id: "e1",
      listId: "l1",
      placeId: "p1",
      addedAt: "",
      place: {
        id: "p1",
        name: "Lello",
        category: "OTHER",
        address: null,
        priceLevel: null,
        averageRating: null,
        reviewCount: 0,
        city: null,
      },
    });
  });

  it.each([
    null,
    { id: "e1", listId: "l1", placeId: "p1" },
    { id: "e1", listId: "l1", placeId: "p1", place: { id: "p1" } },
    { id: "e1", listId: "l1", place: { name: "Lello" } },
  ])("is null for %j", (value) => {
    expect(parseListEntry(value)).toBeNull();
  });

  it("reads a list of entries, skipping the broken ones; null when it is not an array", () => {
    expect(parseListEntries([entry("l1", "p1"), { id: 2 }])).toEqual([
      entry("l1", "p1"),
    ]);
    expect(parseListEntries({})).toBeNull();
  });
});

describe("listIdsWithPlace", () => {
  it("names the loaded lists that have the place", () => {
    const state = ready([list("a"), list("b"), list("c")], {
      a: [entry("a", "p1")],
      b: [entry("b", "p2")],
      c: [entry("c", "p1"), entry("c", "p2")],
    });

    expect(listIdsWithPlace(state, "p1")).toEqual(new Set(["a", "c"]));
    expect(listIdsWithPlace(state, "p3")).toEqual(new Set());
  });
});

describe("unbookmarkedPlaces (AC3)", () => {
  it("names each place of the lists that is no longer bookmarked, once", () => {
    const state = ready([list("a"), list("b")], {
      a: [entry("a", "p1"), entry("a", "p2")],
      b: [entry("b", "p1")],
    });

    expect(unbookmarkedPlaces(state, (id) => id === "p2")).toEqual(["p1"]);
    expect(unbookmarkedPlaces(state, () => true)).toEqual([]);
  });
});

describe("savedListsReducer: the lists", () => {
  it("starts idle with nothing loaded", () => {
    expect(initialSavedListsState).toEqual({
      status: "idle",
      lists: [],
      message: null,
      entries: {},
      pending: [],
    });
  });

  it("keeps the lists it has while loading again, and replaces them when loaded", () => {
    const loading = savedListsReducer(ready([list("a")]), { type: "load" });
    expect(loading.status).toBe("loading");
    expect(loading.lists).toEqual([list("a")]);

    const loaded = savedListsReducer(loading, {
      type: "loaded",
      lists: [list("b")],
    });
    expect(loaded.status).toBe("ready");
    expect(loaded.lists).toEqual([list("b")]);
  });

  it("keeps the message when loading fails", () => {
    const failed = savedListsReducer(initialSavedListsState, {
      type: "load-failed",
      message: "No",
    });
    expect(failed.status).toBe("error");
    expect(failed.message).toBe("No");
  });

  it("puts a new list last, empty, as the API orders them by creation (AC1 of #47)", () => {
    const next = savedListsReducer(ready([list("a")]), {
      type: "created",
      list: list("b"),
    });
    expect(next.lists).toEqual([list("a"), list("b")]);
    expect(next.entries.b).toEqual({ status: "ready", entries: [] });
  });

  it("does not add the same list twice", () => {
    expect(
      savedListsReducer(ready([list("a"), list("b")]), {
        type: "created",
        list: list("a", "Again"),
      }).lists
    ).toEqual([list("b"), list("a", "Again")]);
  });

  it("shows the new name in the same place (AC2 of #47)", () => {
    expect(
      savedListsReducer(ready([list("a"), list("b"), list("c")]), {
        type: "renamed",
        list: list("b", "Renamed"),
      }).lists
    ).toEqual([list("a"), list("b", "Renamed"), list("c")]);
  });

  it("removes only the deleted list, with its places and its pending changes (AC3 of #47)", () => {
    const next = savedListsReducer(
      ready(
        [list("a"), list("b")],
        { a: [entry("a", "p1")], b: [entry("b", "p1")] },
        [entryKey("a", "p2"), entryKey("b", "p2")]
      ),
      { type: "deleted", id: "a" }
    );

    expect(next.lists).toEqual([list("b")]);
    expect(Object.keys(next.entries)).toEqual(["b"]);
    expect(next.entries.b.entries).toEqual([entry("b", "p1")]);
    expect(next.pending).toEqual([entryKey("b", "p2")]);
  });
});

describe("savedListsReducer: the places of a list", () => {
  it("loads the places of a list, keeping the old ones while it loads", () => {
    const state = ready([list("a")], { a: [entry("a", "p1")] });

    const loading = savedListsReducer(state, {
      type: "entries-load",
      listId: "a",
    });
    expect(loading.entries.a).toEqual({
      status: "loading",
      entries: [entry("a", "p1")],
    });

    const loaded = savedListsReducer(loading, {
      type: "entries-loaded",
      listId: "a",
      entries: [entry("a", "p2")],
    });
    expect(loaded.entries.a).toEqual({
      status: "ready",
      entries: [entry("a", "p2")],
    });
  });

  it("marks a list whose places could not be loaded", () => {
    expect(
      savedListsReducer(ready([list("a")]), {
        type: "entries-failed",
        listId: "a",
      }).entries.a
    ).toEqual({ status: "error", entries: [] });

    expect(
      savedListsReducer(ready([list("a")]), {
        type: "entries-load",
        listId: "a",
      }).entries.a
    ).toEqual({ status: "loading", entries: [] });
  });

  it("marks a change as pending once", () => {
    const once = savedListsReducer(ready([list("a")]), {
      type: "entry-started",
      listId: "a",
      placeId: "p1",
    });
    expect(once.pending).toEqual(["a:p1"]);
    expect(
      savedListsReducer(once, {
        type: "entry-started",
        listId: "a",
        placeId: "p1",
      })
    ).toBe(once);
  });

  it("shows an added place first in the list, once (AC1)", () => {
    const next = savedListsReducer(
      ready([list("a")], { a: [entry("a", "p1"), entry("a", "p2")] }, ["a:p2"]),
      { type: "entry-added", entry: entry("a", "p2") }
    );

    expect(next.entries.a.entries.map((item) => item.placeId)).toEqual([
      "p2",
      "p1",
    ]);
    expect(next.pending).toEqual([]);
  });

  it("does not invent the places of a list that was not loaded", () => {
    const next = savedListsReducer(ready([list("a")], {}, ["a:p1"]), {
      type: "entry-added",
      entry: entry("a", "p1"),
    });
    expect(next.entries).toEqual({});
    expect(next.pending).toEqual([]);
  });

  it("removes a place from one list and keeps it in the others (AC2)", () => {
    const next = savedListsReducer(
      ready(
        [list("a"), list("b")],
        { a: [entry("a", "p1")], b: [entry("b", "p1")] },
        ["a:p1"]
      ),
      { type: "entry-removed", listId: "a", placeId: "p1" }
    );

    expect(next.entries.a.entries).toEqual([]);
    expect(next.entries.b.entries).toEqual([entry("b", "p1")]);
    expect(next.pending).toEqual([]);
  });

  it("keeps the places when a change fails", () => {
    const state = ready([list("a")], { a: [entry("a", "p1")] }, ["a:p1"]);
    const next = savedListsReducer(state, {
      type: "entry-failed",
      listId: "a",
      placeId: "p1",
    });

    expect(next.entries).toEqual(state.entries);
    expect(next.pending).toEqual([]);
  });

  it("takes an unbookmarked place out of every list (AC3)", () => {
    const state = ready([list("a"), list("b")], {
      a: [entry("a", "p1"), entry("a", "p2")],
      b: [entry("b", "p1")],
    });

    const next = savedListsReducer(state, {
      type: "places-unbookmarked",
      placeIds: ["p1"],
    });
    expect(next.entries.a.entries).toEqual([entry("a", "p2")]);
    expect(next.entries.b.entries).toEqual([]);

    expect(
      savedListsReducer(state, { type: "places-unbookmarked", placeIds: [] })
    ).toBe(state);
  });
});

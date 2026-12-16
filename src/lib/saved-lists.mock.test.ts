import { describe, expect, it, vi } from "vitest";
import type { SavedList } from "@/domain/saved-places/saved-lists";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";
import { createListsMock, memoryStore } from "./saved-lists.mock";

const place = (id: string): SavedPlaceSummary => ({
  id,
  name: `Place ${id}`,
  category: "MUSEUM",
});

function mock(bookmarked: SavedPlaceSummary[] | null = []) {
  let n = 0;
  let clock = 0;
  const store = memoryStore<SavedList>();
  const bookmarks = { current: bookmarked };
  const fetcher = createListsMock({
    store,
    bookmarks: async () => bookmarks.current,
    delayMs: 0,
    newId: () => `l${++n}`,

    now: () => new Date(Date.UTC(2026, 11, 16, 10, 0, clock++)),
  });
  const send = (path: string, method = "GET", body?: unknown) =>
    fetcher(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { store, send, bookmarks };
}

describe("the Lists API mock answers as the routes of #48", () => {
  it("creates a list with the trimmed name (201) and returns it when the lists are read", async () => {
    const { send } = mock();

    const created = await send("/api/lists", "POST", { name: "  Cafés  " });
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({
      id: "l1",
      name: "Cafés",
      createdAt: "2026-12-16T10:00:00.000Z",
    });

    const read = await send("/api/lists");
    expect(read.status).toBe(200);
    expect((await read.json()).map((l: { name: string }) => l.name)).toEqual([
      "Cafés",
    ]);
  });

  it.each([
    [{ name: "   " }, "Give the list a name"],
    [{ name: "a".repeat(61) }, "The name can have 60 characters at most"],
    [undefined, "Invalid request body"],
  ])("answers 400 with error and errors for %j", async (body, error) => {
    const { send } = mock();

    const response = await send("/api/lists", "POST", body);
    expect(response.status).toBe(400);
    const answer = await response.json();
    expect(answer.error).toBe(error);
    expect(answer.errors).toBeTypeOf("object");
  });

  it("answers 409 for a name the user already has", async () => {
    const { send } = mock();
    await send("/api/lists", "POST", { name: "Cafés" });

    const response = await send("/api/lists", "POST", { name: "Cafés " });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe(
      "You already have a list with this name"
    );
  });

  it("renames a list, and keeps it when the name is the same", async () => {
    const { send } = mock();
    await send("/api/lists", "POST", { name: "Cafés" });

    const same = await send("/api/lists/l1", "PATCH", { name: "Cafés" });
    expect(same.status).toBe(200);

    const renamed = await send("/api/lists/l1", "PATCH", { name: "Bars" });
    expect(renamed.status).toBe(200);
    expect((await renamed.json()).name).toBe("Bars");
  });

  it("does not rename to an empty name, a name in use or a list that does not exist", async () => {
    const { send } = mock();
    await send("/api/lists", "POST", { name: "Cafés" });
    await send("/api/lists", "POST", { name: "Bars" });

    expect((await send("/api/lists/l1", "PATCH", { name: "" })).status).toBe(
      400
    );
    expect(
      (await send("/api/lists/l1", "PATCH", { name: "Bars" })).status
    ).toBe(409);
    expect(
      (await send("/api/lists/nope", "PATCH", { name: "New" })).status
    ).toBe(404);
  });

  it("deletes a list (204), and answers 404 the second time", async () => {
    const { send, store } = mock();
    await send("/api/lists", "POST", { name: "Cafés" });

    expect((await send("/api/lists/l1", "DELETE")).status).toBe(204);
    expect(store.read()).toEqual([]);
    expect((await send("/api/lists/l1", "DELETE")).status).toBe(404);
  });

  it("answers 404 for a request it does not know", async () => {
    const { send } = mock();
    expect((await send("/api/lists", "PUT")).status).toBe(404);
  });

  it("keeps the lists in sessionStorage by default, and waits before answering", async () => {
    const storage = new Map<string, string>();
    const sessionStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    };
    const previous = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      value: { sessionStorage },
      configurable: true,
    });

    try {
      const first = createListsMock({ delayMs: 1 });
      await first("/api/lists", {
        method: "POST",
        body: JSON.stringify({ name: "Cafés" }),
      });

      const second = createListsMock({ delayMs: 0 });
      const lists = await (await second("/api/lists")).json();
      expect(lists.map((l: { name: string }) => l.name)).toEqual(["Cafés"]);

      storage.set("detourist:mock-lists", "{");
      const third = createListsMock({ delayMs: 0 });
      expect((await third("/api/lists")).status).toBe(200);
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: previous,
        configurable: true,
      });
    }
  });

  it("works with no window, in memory", async () => {
    const fetcher = createListsMock({ delayMs: 0 });
    const created = await fetcher("/api/lists", {
      method: "POST",
      body: JSON.stringify({ name: "Cafés" }),
    });
    expect(created.status).toBe(201);
    expect(await (await fetcher("/api/lists")).json()).toHaveLength(1);
  });
});

describe("the List entries API mock answers as the routes of #51", () => {
  async function withList(bookmarked: SavedPlaceSummary[] | null) {
    const m = mock(bookmarked);
    await m.send("/api/lists", "POST", { name: "Cafés" });
    await m.send("/api/lists", "POST", { name: "Bars" });
    return m;
  }

  it("adds a bookmarked place (201) and shows it in the list, newest first (AC1)", async () => {
    const { send } = await withList([place("p1"), place("p2")]);

    const created = await send("/api/lists/l1/entries", "POST", {
      placeId: "p1",
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      listId: "l1",
      placeId: "p1",
      place: place("p1"),
    });
    await send("/api/lists/l1/entries", "POST", { placeId: "p2" });

    const read = await send("/api/lists/l1/entries");
    expect(read.status).toBe(200);
    expect(
      (await read.json()).map((e: { placeId: string }) => e.placeId)
    ).toEqual(["p2", "p1"]);
    expect(await (await send("/api/lists/l2/entries")).json()).toEqual([]);
  });

  it("refuses a place that is not bookmarked with 400 NOT_BOOKMARKED (AC4)", async () => {
    const { send } = await withList([]);

    const response = await send("/api/lists/l1/entries", "POST", {
      placeId: "p1",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Bookmark this place before adding it to a list",
      reason: "NOT_BOOKMARKED",
    });
  });

  it("refuses the same place twice in a list with 409 ALREADY_IN_LIST", async () => {
    const { send } = await withList([place("p1")]);
    await send("/api/lists/l1/entries", "POST", { placeId: "p1" });

    const response = await send("/api/lists/l1/entries", "POST", {
      placeId: "p1",
    });
    expect(response.status).toBe(409);
    expect((await response.json()).reason).toBe("ALREADY_IN_LIST");
  });

  it("answers 400 without a placeId and 404 for a list that does not exist", async () => {
    const { send } = await withList([place("p1")]);

    expect((await send("/api/lists/l1/entries", "POST", {})).status).toBe(400);
    expect((await send("/api/lists/nope/entries")).status).toBe(404);
  });

  it("removes a place from one list only (AC2), and answers 404 the second time", async () => {
    const { send } = await withList([place("p1")]);
    await send("/api/lists/l1/entries", "POST", { placeId: "p1" });
    await send("/api/lists/l2/entries", "POST", { placeId: "p1" });

    expect((await send("/api/lists/l1/entries/p1", "DELETE")).status).toBe(204);
    expect(await (await send("/api/lists/l1/entries")).json()).toEqual([]);
    expect(await (await send("/api/lists/l2/entries")).json()).toHaveLength(1);
    expect((await send("/api/lists/l1/entries/p1", "DELETE")).status).toBe(404);
  });

  it("takes a place out of every list when its bookmark is removed (AC3)", async () => {
    const { send, bookmarks } = await withList([place("p1"), place("p2")]);
    await send("/api/lists/l1/entries", "POST", { placeId: "p1" });
    await send("/api/lists/l1/entries", "POST", { placeId: "p2" });
    await send("/api/lists/l2/entries", "POST", { placeId: "p1" });

    bookmarks.current = [place("p2")];

    expect(
      (await (await send("/api/lists/l1/entries")).json()).map(
        (e: { placeId: string }) => e.placeId
      )
    ).toEqual(["p2"]);
    expect(await (await send("/api/lists/l2/entries")).json()).toEqual([]);

    bookmarks.current = [place("p1"), place("p2")];
    expect(await (await send("/api/lists/l2/entries")).json()).toEqual([]);
  });

  it("drops the places of a deleted list", async () => {
    const { send } = await withList([place("p1")]);
    await send("/api/lists/l1/entries", "POST", { placeId: "p1" });
    await send("/api/lists/l1", "DELETE");

    expect((await send("/api/lists/l1/entries")).status).toBe(404);
  });

  it("answers 500 when the bookmarks cannot be read", async () => {
    const { send } = await withList(null);
    expect((await send("/api/lists/l1/entries")).status).toBe(500);
  });

  it("answers 404 for a request it does not know", async () => {
    const { send } = await withList([]);
    expect((await send("/api/lists/l1/entries", "PUT")).status).toBe(404);
  });

  it("reads the real bookmarks by default", async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify([
            { type: "BOOKMARK", savedAt: "2026-12-16", place: place("p1") },
            { type: "WISHLIST", savedAt: "2026-12-16", place: place("p2") },
          ]),
          { status: 200 }
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const fetcher = createListsMock({
        store: memoryStore<SavedList>([
          { id: "l1", name: "Cafés", createdAt: "" },
        ]),
        delayMs: 0,
      });
      const add = (placeId: string) =>
        fetcher("/api/lists/l1/entries", {
          method: "POST",
          body: JSON.stringify({ placeId }),
        });

      expect((await add("p1")).status).toBe(201);
      expect((await add("p2")).status).toBe(400);
      expect(fetchMock).toHaveBeenCalledWith("/api/saved-places", {
        cache: "no-store",
      });

      fetchMock.mockImplementation(
        async () => new Response(null, { status: 500 })
      );
      expect((await add("p1")).status).toBe(500);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addListEntry,
  createList,
  deleteList,
  fetchListEntries,
  fetchLists,
  listsApiMocked,
  removeListEntry,
  renameList,
} from "./saved-lists";

const LIST = {
  id: "l1",
  name: "Cafés",
  createdAt: "2026-12-16T10:00:00.000Z",
};

const fetchMock = vi.fn();

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(body === undefined ? null : JSON.stringify(body), { status })
  );
}

describe("the Lists API calls, against the real routes", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_LISTS_API_MOCK", "false");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("is not mocked when the flag is false", () => {
    expect(listsApiMocked()).toBe(false);
  });

  describe("fetchLists", () => {
    it("reads the lists", async () => {
      answer(200, [LIST]);
      expect(await fetchLists()).toEqual({ ok: true, lists: [LIST] });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists", {
        cache: "no-store",
      });
    });

    it("says the session expired on 401", async () => {
      answer(401);
      expect(await fetchLists()).toEqual({
        ok: false,
        message: "Your session expired. Log in again.",
      });
    });

    it.each([
      ["a server error", () => answer(500)],
      ["a body that is not a list", () => answer(200, { lists: [] })],
      ["a network error", () => fetchMock.mockRejectedValueOnce(new Error())],
    ])("fails on %s", async (_, setUp) => {
      setUp();
      expect(await fetchLists()).toEqual({
        ok: false,
        message: "Could not load your lists. Please try again.",
      });
    });
  });

  describe("createList", () => {
    it("posts the name and returns the list", async () => {
      answer(201, LIST);
      expect(await createList("Cafés")).toEqual({ ok: true, list: LIST });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Cafés" }),
      });
    });

    it.each([
      [400, { error: "Give the list a name" }, "Give the list a name"],
      [
        409,
        { error: "You already have a list with this name" },
        "You already have a list with this name",
      ],
      [409, {}, "Could not create the list. Please try again."],
      [401, undefined, "Your session expired. Log in again."],
      [500, undefined, "Could not create the list. Please try again."],
      [201, { nope: true }, "Could not create the list. Please try again."],
    ])("answers %i with the message to show", async (status, body, message) => {
      answer(status, body);
      expect(await createList("Cafés")).toEqual({ ok: false, message });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect((await createList("Cafés")).ok).toBe(false);
    });
  });

  describe("renameList", () => {
    it("patches the list and returns it", async () => {
      answer(200, { ...LIST, name: "Bars" });
      expect(await renameList("l 1", "Bars")).toEqual({
        ok: true,
        list: { ...LIST, name: "Bars" },
      });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists/l%201", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Bars" }),
      });
    });

    it("says the list is gone on 404", async () => {
      answer(404, { error: "List not found" });
      expect(await renameList("l1", "Bars")).toEqual({
        ok: false,
        message: "This list does not exist any more.",
      });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect(await renameList("l1", "Bars")).toEqual({
        ok: false,
        message: "Could not rename the list. Please try again.",
      });
    });
  });

  describe("deleteList", () => {
    it.each([204, 404])("is done on %i", async (status) => {
      answer(status);
      expect(await deleteList("l1")).toEqual({ ok: true });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists/l1", {
        method: "DELETE",
      });
    });

    it.each([
      [401, "Your session expired. Log in again."],
      [500, "Could not delete the list. Please try again."],
    ])("fails on %i", async (status, message) => {
      answer(status);
      expect(await deleteList("l1")).toEqual({ ok: false, message });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect((await deleteList("l1")).ok).toBe(false);
    });
  });
});

const ENTRY = {
  id: "e1",
  listId: "l1",
  placeId: "p1",
  addedAt: "2026-12-16T10:00:00.000Z",
  place: {
    id: "p1",
    name: "Lello",
    category: "SHOP",
    address: null,
    averageRating: null,
    reviewCount: 0,
    priceLevel: null,
    city: null,
  },
};

describe("the List entries API calls, against the real routes", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_LISTS_API_MOCK", "false");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  describe("fetchListEntries", () => {
    it("reads the places of the list", async () => {
      answer(200, [ENTRY]);
      expect(await fetchListEntries("l 1")).toEqual({
        ok: true,
        entries: [ENTRY],
      });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists/l%201/entries", {
        cache: "no-store",
      });
    });

    it.each([
      [401, undefined, "Your session expired. Log in again."],
      [404, undefined, "This list does not exist any more."],
      [
        500,
        undefined,
        "Could not load the places of this list. Please try again.",
      ],
      [200, {}, "Could not load the places of this list. Please try again."],
    ])("fails on %i", async (status, body, message) => {
      answer(status, body);
      expect(await fetchListEntries("l1")).toEqual({ ok: false, message });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect((await fetchListEntries("l1")).ok).toBe(false);
    });
  });

  describe("addListEntry", () => {
    it("posts the place and returns the entry (AC1)", async () => {
      answer(201, ENTRY);
      expect(await addListEntry("l1", "p1")).toEqual({
        ok: true,
        entry: ENTRY,
      });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists/l1/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId: "p1" }),
      });
    });

    it.each([
      [
        400,
        { error: "x", reason: "NOT_BOOKMARKED" },
        {
          reason: "NOT_BOOKMARKED",
          message: "Bookmark this place before adding it to a list.",
        },
      ],
      [
        409,
        { error: "x", reason: "ALREADY_IN_LIST" },
        {
          reason: "ALREADY_IN_LIST",
          message: "The place is already in this list.",
        },
      ],
      [
        404,
        { error: "Place not found" },
        { message: "This place does not exist any more." },
      ],
      [
        404,
        { error: "List not found" },
        { message: "This list does not exist any more." },
      ],
      [401, undefined, { message: "Your session expired. Log in again." }],
      [
        500,
        undefined,
        { message: "Could not add the place to the list. Please try again." },
      ],
      [
        201,
        { id: "e1" },
        { message: "Could not add the place to the list. Please try again." },
      ],
    ])("answers %i with the message to show", async (status, body, failure) => {
      answer(status, body);
      expect(await addListEntry("l1", "p1")).toEqual({ ok: false, ...failure });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect((await addListEntry("l1", "p1")).ok).toBe(false);
    });
  });

  describe("removeListEntry", () => {
    it.each([204, 404])("is done on %i (AC2)", async (status) => {
      answer(status);
      expect(await removeListEntry("l1", "p/1")).toEqual({ ok: true });
      expect(fetchMock).toHaveBeenCalledWith("/api/lists/l1/entries/p%2F1", {
        method: "DELETE",
      });
    });

    it.each([
      [401, "Your session expired. Log in again."],
      [500, "Could not remove the place from the list. Please try again."],
    ])("fails on %i", async (status, message) => {
      answer(status);
      expect(await removeListEntry("l1", "p1")).toEqual({
        ok: false,
        message,
      });
    });

    it("fails on a network error", async () => {
      fetchMock.mockRejectedValueOnce(new Error());
      expect((await removeListEntry("l1", "p1")).ok).toBe(false);
    });
  });
});

describe("the Lists API calls, against the mock", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("uses the mock by default and never calls the network", async () => {
    expect(listsApiMocked()).toBe(true);

    const created = await createList("Mocked cafés");
    expect(created.ok).toBe(true);
    const lists = await fetchLists();
    expect(lists.ok && lists.lists.map((l) => l.name)).toContain(
      "Mocked cafés"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

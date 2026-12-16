import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createList,
  deleteList,
  fetchLists,
  listsApiMocked,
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

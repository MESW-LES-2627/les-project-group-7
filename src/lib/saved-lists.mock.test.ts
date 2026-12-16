import { describe, expect, it } from "vitest";
import { createListsMock, memoryStore } from "./saved-lists.mock";

function mock() {
  let n = 0;
  const store = memoryStore();
  const fetcher = createListsMock({
    store,
    delayMs: 0,
    newId: () => `l${++n}`,
    now: () => new Date("2026-12-16T10:00:00.000Z"),
  });
  const send = (path: string, method = "GET", body?: unknown) =>
    fetcher(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { store, send };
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

      // A new mock, as after a reload of the page, reads them back.
      const second = createListsMock({ delayMs: 0 });
      const lists = await (await second("/api/lists")).json();
      expect(lists.map((l: { name: string }) => l.name)).toEqual(["Cafés"]);

      // A broken copy is ignored.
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

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type Handler = typeof import("./route").GET;

// The route keeps its cache and its 1 request per second limiter in module memory.
async function freshGet(): Promise<Handler> {
  vi.resetModules();
  return (await import("./route")).GET;
}

function call(get: Handler, query: string) {
  return get(new Request(`http://x/api/osm/search?${query}`));
}

const HIT = {
  osm_type: "node",
  osm_id: 7,
  lat: "41.14",
  lon: "-8.61",
  display_name: "Livraria Lello, Rua das Carmelitas, Porto",
  address: { road: "Rua das Carmelitas", city: "Porto" },
};

function nominatim(items: unknown) {
  return async () => new Response(JSON.stringify(items), { status: 200 });
}

describe("GET /api/osm/search", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(["", "q=a", "q=%20%20"])(
    "answers an empty list, with no network call, for a query shorter than 2 characters (%s)",
    async (query) => {
      const get = await freshGet();
      const res = await call(get, query);
      expect(await res.json()).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("searches Nominatim with the city added to the query and parses the results", async () => {
    fetchMock.mockImplementation(nominatim([HIT]));
    const get = await freshGet();

    const results = await (await call(get, "q=Lello&city=Porto")).json();

    expect(String(fetchMock.mock.calls[0][0])).toContain("q=Lello%2C%20Porto");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ latitude: 41.14, longitude: -8.61 });
  });

  it("caps the limit at 10", async () => {
    fetchMock.mockImplementation(nominatim([]));
    const get = await freshGet();

    await call(get, "q=museu&limit=50");

    expect(String(fetchMock.mock.calls[0][0])).toContain("limit=10");
  });

  it("serves a repeated search from the cache, which does not count towards the 1 per second limit", async () => {
    fetchMock.mockImplementation(nominatim([HIT]));
    const get = await freshGet();

    await call(get, "q=Lello");
    const second = await call(get, "q=lello"); // same key, ignoring case

    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again once the cached search is older than 15 minutes", async () => {
    fetchMock.mockImplementation(nominatim([HIT]));
    const get = await freshGet();

    await call(get, "q=Lello");
    vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1);
    await call(get, "q=Lello");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("answers 429 with Retry-After for a second new search within a second", async () => {
    fetchMock.mockImplementation(nominatim([]));
    const get = await freshGet();

    await call(get, "q=first");
    const res = await call(get, "q=second");

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("evicts the oldest search when the cache is full (100 searches)", async () => {
    fetchMock.mockImplementation(nominatim([HIT]));
    const get = await freshGet();

    for (let i = 0; i <= 100; i++) {
      vi.setSystemTime(Date.now() + 1500); // the limiter allows 1 new search a second
      await call(get, `q=place${i}`);
    }
    expect(fetchMock).toHaveBeenCalledTimes(101);

    vi.setSystemTime(Date.now() + 1500);
    await call(get, "q=place0"); // evicted
    expect(fetchMock).toHaveBeenCalledTimes(102);
    await call(get, "q=place100"); // still cached
    expect(fetchMock).toHaveBeenCalledTimes(102);
  });

  it("answers an empty list when Nominatim answers an error status", async () => {
    fetchMock.mockImplementation(
      async () => new Response("busy", { status: 503 })
    );
    const get = await freshGet();
    const res = await call(get, "q=Lello");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it("answers an empty list when the answer is not a list", async () => {
    fetchMock.mockImplementation(nominatim({ error: "x" }));
    const get = await freshGet();
    expect(await (await call(get, "q=Lello")).json()).toEqual([]);
  });

  it("answers an empty list when the request fails or times out", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));
    const get = await freshGet();
    const res = await call(get, "q=Lello");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });
});

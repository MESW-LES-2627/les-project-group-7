import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { placeFindMany } = vi.hoisted(() => ({ placeFindMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { place: { findMany: placeFindMany } },
}));

type Handler = typeof import("./route").GET;

// The route keeps its cache in module memory, so every test loads a fresh copy of it.
async function freshGet(): Promise<Handler> {
  vi.resetModules();
  return (await import("./route")).GET;
}

const BOX = "south=41.14&west=-8.62&north=41.16&east=-8.60";

function call(get: Handler, query = BOX) {
  return get(new Request(`http://x/api/osm?${query}`));
}

function overpass(elements: unknown[]) {
  return new Response(JSON.stringify({ elements }), { status: 200 });
}

const MUSEUM = {
  type: "node",
  id: 1,
  lat: 41.15,
  lon: -8.61,
  tags: { name: "Museu Teste", tourism: "museum" },
};

describe("GET /api/osm", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", fetchMock);
    placeFindMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers 400 when a coordinate is missing or not a number", async () => {
    const get = await freshGet();
    const res = await call(get, "south=41.14&west=-8.62&north=abc");
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers an empty list for a box wider than 0.25 degrees, without a network call", async () => {
    const get = await freshGet();
    const res = await call(get, "south=40&west=-9&north=41&east=-8");
    expect(await res.json()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the discovered places with no rating when the database has none of them", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    const get = await freshGet();

    const places = await (await call(get)).json();

    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      name: "Museu Teste",
      latitude: 41.15,
      longitude: -8.61,
      averageRating: null,
      reviewCount: 0,
      isDiscovered: true,
    });
  });

  it("skips elements with no name or with an osm type we do not know", async () => {
    fetchMock.mockImplementation(async () =>
      overpass([
        { ...MUSEUM, tags: { tourism: "museum" } },
        { ...MUSEUM, id: 2, type: "planet" },
        { ...MUSEUM, id: 3, tags: undefined },
        { ...MUSEUM, id: 4, tags: { name: "Ficou", tourism: "museum" } },
      ])
    );
    const get = await freshGet();

    const places = await (await call(get)).json();

    expect(places.map((p: { name: string }) => p.name)).toEqual(["Ficou"]);
  });

  it("overlays the rating of the saved place matched by osm id, then by name", async () => {
    fetchMock.mockImplementation(async () =>
      overpass([
        MUSEUM,
        { ...MUSEUM, id: 2, tags: { name: "  Café Velho ", amenity: "cafe" } },
      ])
    );
    placeFindMany.mockResolvedValue([
      {
        id: "db1",
        osmId: "node/1",
        name: "Other name",
        averageRating: 4.5,
        reviewCount: 7,
      },
      {
        id: "db2",
        osmId: null,
        name: "café velho",
        latitude: 41.1505,
        longitude: -8.61,
        averageRating: 3,
        reviewCount: 2,
      },
    ]);
    const get = await freshGet();

    const places = await (await call(get)).json();

    expect(places[0]).toMatchObject({
      id: "db1",
      averageRating: 4.5,
      reviewCount: 7,
      isDiscovered: false,
    });
    expect(places[1]).toMatchObject({
      id: "db2",
      averageRating: 3,
      reviewCount: 2,
      isDiscovered: false,
    });
  });

  it("keeps a place apart from a saved one with the same name in another street", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    placeFindMany.mockResolvedValue([
      {
        id: "db-far",
        osmId: "node/900",
        name: "Museu Teste",
        latitude: 41.156,
        longitude: -8.61,
        averageRating: 4.5,
        reviewCount: 7,
      },
    ]);
    const get = await freshGet();

    const [found] = await (await call(get)).json();

    expect(found).toMatchObject({ reviewCount: 0, isDiscovered: true });
    expect(found.id).not.toBe("db-far");
  });

  it("matches the nearest of the saved places with the same name", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    const saved = (id: string, latitude: number) => ({
      id,
      osmId: null,
      name: "Museu Teste",
      latitude,
      longitude: -8.61,
      averageRating: null,
      reviewCount: 0,
    });
    placeFindMany.mockResolvedValue([
      saved("near", 41.1501),
      saved("less-near", 41.151),
    ]);
    const get = await freshGet();

    expect((await (await call(get)).json())[0].id).toBe("near");
  });

  it.each([
    ["Porto", 41.15, -8.61],
    ["Paris", 48.8566, 2.3522],
    ["Berlin", 52.52, 13.4],
    ["", 38.72, -9.14],
  ])(
    "gives a place with no street the name of its own city (%s)",
    async (city, lat, lon) => {
      fetchMock.mockImplementation(async () =>
        overpass([{ ...MUSEUM, lat, lon }])
      );
      const get = await freshGet();

      expect((await (await call(get)).json())[0].address).toBe(city);
    }
  );

  it("serves a repeated box from the cache, without asking Overpass again", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    const get = await freshGet();

    await call(get);
    await call(get);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks Overpass again once the cached box is older than 15 minutes", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(async () => overpass([MUSEUM]));
      const get = await freshGet();

      await call(get);
      vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1);
      await call(get);

      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("evicts the oldest box when the cache is full (200 boxes)", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    const get = await freshGet();
    const box = (i: number) =>
      `south=${(41 + i * 0.001).toFixed(3)}&west=-8.62&north=${(41.01 + i * 0.001).toFixed(3)}&east=-8.60`;

    for (let i = 0; i <= 200; i++) await call(get, box(i));
    expect(fetchMock).toHaveBeenCalledTimes(201);

    await call(get, box(0)); // the first box was evicted
    expect(fetchMock).toHaveBeenCalledTimes(202);
    await call(get, box(200)); // the last one is still cached
    expect(fetchMock).toHaveBeenCalledTimes(202);
  });

  it("tries the next mirror when one fails, answers an error status or sends junk", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(overpass([MUSEUM]));
    const get = await freshGet();

    const places = await (await call(get)).json();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(places).toHaveLength(1);
  });

  it("ignores an Overpass answer that has no elements list", async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ remark: "x" }), { status: 200 })
    );
    const get = await freshGet();

    await call(get);

    expect(fetchMock).toHaveBeenCalledTimes(3); // all mirrors tried
  });

  it("falls back to the saved places when every mirror fails", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    placeFindMany.mockResolvedValue([
      {
        id: "db1",
        name: "Saved",
        description: null,
        category: "MUSEUM",
        address: "Rua X",
        latitude: 41.15,
        longitude: -8.61,
        priceLevel: null,
        averageRating: 4,
        reviewCount: 3,
        osmId: "node/9",
      },
    ]);
    const get = await freshGet();

    const places = await (await call(get)).json();

    expect(places).toEqual([
      {
        id: "db1",
        name: "Saved",
        description: null,
        category: "MUSEUM",
        address: "Rua X",
        latitude: 41.15,
        longitude: -8.61,
        priceLevel: null,
        averageRating: 4,
        reviewCount: 3,
        isDiscovered: false,
      },
    ]);
  });

  it("falls back to the saved places when Overpass answers with no element", async () => {
    fetchMock.mockImplementation(async () => overpass([]));
    const get = await freshGet();

    await call(get);

    expect(placeFindMany).toHaveBeenCalledTimes(1);
  });

  it("answers an empty list with 200 when the database fails", async () => {
    fetchMock.mockImplementation(async () => overpass([MUSEUM]));
    placeFindMany.mockRejectedValue(new Error("db down"));
    const get = await freshGet();

    const res = await call(get);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });
});

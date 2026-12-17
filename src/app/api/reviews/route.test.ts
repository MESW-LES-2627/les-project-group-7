import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  placeFindUnique,
  placeCreateMany,
  placeFindFirstOrThrow,
  reviewFindUnique,
  reviewFindMany,
  reviewCreate,
  transaction,
  requireUser,
  refreshPlaceStats,
  markPlaceVisited,
} = vi.hoisted(() => ({
  placeFindUnique: vi.fn(),
  placeCreateMany: vi.fn(),
  placeFindFirstOrThrow: vi.fn(),
  reviewFindUnique: vi.fn(),
  reviewFindMany: vi.fn(),
  reviewCreate: vi.fn(),
  transaction: vi.fn(),
  requireUser: vi.fn(),
  refreshPlaceStats: vi.fn(),
  markPlaceVisited: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    place: { findUnique: placeFindUnique },
    review: { findUnique: reviewFindUnique, findMany: reviewFindMany },
    $transaction: transaction,
  },
}));
vi.mock("@/lib/guard", () => ({ requireUser }));
vi.mock("@/lib/place-stats", () => ({ refreshPlaceStats, markPlaceVisited }));

import { GET, POST } from "./route";

const tx = {
  review: { create: reviewCreate },
  place: {
    createMany: placeCreateMany,
    findFirstOrThrow: placeFindFirstOrThrow,
  },
};

const GOOD = { placeId: "p1", rating: 4, text: "Nice", priceLevel: "€€" };

function call(body: unknown) {
  return POST(
    new Request("http://x/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

// @covers US-C1-01 AC1 AC2 AC3 AC4 AC5
describe("POST /api/reviews", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireUser.mockResolvedValue({ ok: true, user: { id: "u1" } });
    placeFindUnique.mockResolvedValue({ id: "p1", priceLevel: null });
    reviewFindUnique.mockResolvedValue(null);
    reviewCreate.mockResolvedValue({
      id: "r1",
      userId: "u1",
      placeId: "p1",
      rating: 4,
      text: "Nice",
      priceLevel: "€€",
      user: { id: "u1", username: "ana" },
    });
    refreshPlaceStats.mockResolvedValue({
      id: "p1",
      averageRating: 4,
      reviewCount: 1,
      priceLevel: "€€",
    });
    transaction.mockImplementation(async (callback) => callback(tx));
  });

  it("saves the review, marks the place visited and refreshes its statistics, in one transaction", async () => {
    const response = await call(GOOD);

    expect(response.status).toBe(201);

    expect(reviewCreate).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        placeId: "p1",
        rating: 4,
        text: "Nice",
        priceLevel: "€€",
      },
      include: { user: { select: { id: true, username: true } } },
    });

    // The two policies of ADR-010 get the client of the transaction, not the global one
    expect(markPlaceVisited).toHaveBeenCalledWith(tx, "u1", "p1");
    expect(refreshPlaceStats).toHaveBeenCalledWith(tx, "p1");
    expect(transaction).toHaveBeenCalledTimes(1);

    const created = reviewCreate.mock.invocationCallOrder[0];
    const visited = markPlaceVisited.mock.invocationCallOrder[0];
    const refreshed = refreshPlaceStats.mock.invocationCallOrder[0];
    expect(created).toBeLessThan(visited);
    expect(visited).toBeLessThan(refreshed);

    const body = await response.json();
    expect(body.review.id).toBe("r1");
    expect(body.place).toMatchObject({ averageRating: 4, reviewCount: 1 });
  });

  it("answers 401 without a login and does nothing", async () => {
    requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await call(GOOD);

    expect(response.status).toBe(401);
    expect(transaction).not.toHaveBeenCalled();
    expect(placeFindUnique).not.toHaveBeenCalled();
  });

  it("answers 400 with one message per wrong field and saves nothing", async () => {
    const response = await call({ placeId: "p1", rating: 9, text: " " });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(Object.keys(body.errors).sort()).toEqual([
      "priceLevel",
      "rating",
      "text",
    ]);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await call("{not json");

    expect(response.status).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("answers 404 for a place that does not exist and has no data to be saved from", async () => {
    placeFindUnique.mockResolvedValue(null);

    const response = await call(GOOD);

    expect(response.status).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("puts the review on the place of the catalog that has the same OpenStreetMap id", async () => {
    placeFindUnique
      .mockResolvedValueOnce(null) // by id
      .mockResolvedValueOnce({ id: "p9", priceLevel: null }); // by osmId
    reviewCreate.mockResolvedValue({ id: "r9", placeId: "p9" });
    refreshPlaceStats.mockResolvedValue({ id: "p9", reviewCount: 1 });

    const response = await call({ ...GOOD, placeId: "osm-node-4242" });

    expect(response.status).toBe(201);
    expect(placeFindUnique).toHaveBeenNthCalledWith(2, {
      where: { osmId: "node/4242" },
      select: { id: true, cityId: true },
    });
    expect(reviewCreate.mock.calls[0][0].data.placeId).toBe("p9");
    expect(refreshPlaceStats).toHaveBeenCalledWith(tx, "p9");
  });

  describe("a place found on the map that the catalog does not have yet", () => {
    const mapPlace = {
      name: "Jardim",
      latitude: 41.15,
      longitude: -8.63,
      category: "PARK",
      priceLevel: "FREE",
    };
    const review = (place: unknown, placeId = "osm-node-77") =>
      call({ ...GOOD, placeId, place });
    const savedPlace = () => placeCreateMany.mock.calls[0][0].data[0];

    beforeEach(() => {
      placeFindUnique.mockResolvedValue(null);
      // The place as it is read back after the insert
      placeFindFirstOrThrow.mockResolvedValue({
        id: "osm-node-77",
        cityId: "city-porto",
      });
      reviewCreate.mockResolvedValue({ id: "r5", placeId: "osm-node-77" });
      refreshPlaceStats.mockResolvedValue({
        id: "osm-node-77",
        reviewCount: 1,
      });
    });

    it("is saved in Porto when it is in Porto, with what OpenStreetMap says about its price", async () => {
      const response = await review(mapPlace);

      expect(response.status).toBe(201);
      expect(savedPlace()).toMatchObject({
        id: "osm-node-77",
        osmId: "node/77",
        name: "Jardim",
        category: "PARK",
        cityId: "city-porto",
        priceLevel: "FREE",
        osmPriceLevel: "FREE",
        source: "LAZY_OSM",
      });
      expect(reviewCreate.mock.calls[0][0].data.placeId).toBe("osm-node-77");

      // A place that OpenStreetMap does not tag free has no price from OpenStreetMap
      placeCreateMany.mockClear();
      await review({ ...mapPlace, priceLevel: "€€" }, "osm-node-78");
      expect(savedPlace().osmPriceLevel).toBeNull();
    });

    it("is saved with the charge tag of the map, or without one (US-S11-01)", async () => {
      await review({ ...mapPlace, osmCharge: "6 EUR" });
      expect(savedPlace().osmCharge).toBe("6 EUR");

      placeCreateMany.mockClear();
      await review(mapPlace, "osm-node-79");
      expect(savedPlace().osmCharge).toBeNull();
    });

    it("goes on the place that was saved when it has another id than the one looked up", async () => {
      placeFindFirstOrThrow.mockResolvedValue({
        id: "imported-77",
        cityId: "city-porto",
      });

      const response = await review(mapPlace);

      expect(response.status).toBe(201);
      expect(reviewCreate.mock.calls[0][0].data.placeId).toBe("imported-77");
      expect(markPlaceVisited.mock.calls[0][2]).toBe("imported-77");
      expect(refreshPlaceStats.mock.calls[0][1]).toBe("imported-77");
    });

    it("is saved in the city it is in, not in Porto", async () => {
      const response = await review({
        ...mapPlace,
        name: "Café de Flore",
        latitude: 48.854,
        longitude: 2.3325,
        address: undefined,
      });

      expect(response.status).toBe(201);
      expect(savedPlace()).toMatchObject({
        cityId: "city-paris",
        address: "Paris",
      });
    });

    it("is refused outside Porto, Paris and Berlin, and nothing is saved", async () => {
      const response = await review({
        ...mapPlace,
        latitude: 38.7223,
        longitude: -9.1393,
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body).toEqual({
        error: "For now only places in Porto, Paris and Berlin can be reviewed",
        reason: "OTHER_CITY",
      });
      expect(transaction).not.toHaveBeenCalled();
      expect(placeCreateMany).not.toHaveBeenCalled();
    });

    it("is refused without a real position or a name, instead of being put in the centre of Porto", async () => {
      for (const place of [
        { name: "Jardim" },
        { ...mapPlace, latitude: "41.15" },
        { ...mapPlace, latitude: 91 },
        { ...mapPlace, name: "  " },
      ]) {
        const response = await review(place);

        expect(response.status).toBe(400);
        expect((await response.json()).errors.placeId).toBeTruthy();
      }
      expect(transaction).not.toHaveBeenCalled();
    });

    it("answers 404 when the id is not one of OpenStreetMap", async () => {
      const response = await review(mapPlace, "p404");

      expect(response.status).toBe(404);
      expect(transaction).not.toHaveBeenCalled();
    });

    it("is saved inside the transaction of the review, before it, so a failed review saves no place", async () => {
      await review(mapPlace);

      expect(transaction).toHaveBeenCalledTimes(1);
      expect(placeCreateMany).toHaveBeenCalledWith({
        data: [expect.objectContaining({ id: "osm-node-77" })],
        skipDuplicates: true,
      });
      expect(placeCreateMany.mock.invocationCallOrder[0]).toBeLessThan(
        reviewCreate.mock.invocationCallOrder[0]
      );

      vi.spyOn(console, "error").mockImplementation(() => {});
      placeCreateMany.mockClear();
      refreshPlaceStats.mockRejectedValue(new Error("down"));
      const failed = await review(mapPlace);

      // The insert ran in the transaction that failed, so the database undoes it with the review
      expect(failed.status).toBe(500);
      expect(placeCreateMany).toHaveBeenCalledTimes(1);
    });
  });

  it("answers 409 when the user already reviewed the place, before saving anything", async () => {
    reviewFindUnique.mockResolvedValue({ id: "old" });

    const response = await call(GOOD);

    expect(response.status).toBe(409);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("answers 409 when the database refuses a second review of the same user at the same moment", async () => {
    transaction.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["userId", "placeId"] },
      })
    );

    const response = await call(GOOD);

    expect(response.status).toBe(409);
  });

  it("answers 500 when the statistics cannot be refreshed, and the review is not kept by the route", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The failure is thrown inside the transaction, so the database undoes the review too.
    refreshPlaceStats.mockRejectedValue(new Error("down"));

    const response = await call(GOOD);

    expect(response.status).toBe(500);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/reviews", () => {
  beforeEach(() => vi.resetAllMocks());

  const get = (query: string) =>
    GET(new Request(`http://x/api/reviews${query}`));

  it("answers 400 when the place is not named, and reads nothing", async () => {
    const response = await get("");

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/placeId/);
    expect(reviewFindMany).not.toHaveBeenCalled();
  });

  it("lists the reviews of the place, newest first, with the name of the author", async () => {
    const user = { id: "u2", username: "rui" };
    reviewFindMany.mockResolvedValue([
      { id: "r2", user, _count: { helpfulVotes: 0 }, helpfulVotes: [] },
    ]);

    const response = await get("?placeId=p1");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      { id: "r2", user, helpfulCount: 0, hasVoted: false },
    ]);
    expect(reviewFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { placeId: "p1" },
        orderBy: { createdAt: "desc" },
      })
    );
  });

  it("answers 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    reviewFindMany.mockRejectedValue(new Error("down"));

    const response = await get("?placeId=p1");

    expect(response.status).toBe(500);
  });
});

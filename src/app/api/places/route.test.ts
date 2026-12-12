import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { place: { findMany } } }));

import { GET } from "./route";

function call(query = "") {
  return GET(new Request(`http://x/api/places${query}`));
}

describe("GET /api/places", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    findMany.mockResolvedValue([{ id: "p1", name: "Ribeira" }]);
  });

  it("lists every place, best rated first, when there is no filter", async () => {
    const res = await call();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "p1", name: "Ribeira" }]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        orderBy: [{ averageRating: "desc" }, { name: "asc" }],
      })
    );
  });

  it("filters by city name, ignoring case", async () => {
    await call("?city=porto");
    expect(findMany.mock.calls[0][0].where).toEqual({
      city: { name: { contains: "porto", mode: "insensitive" } },
    });
  });

  it("filters by category", async () => {
    await call("?category=MUSEUM");
    expect(findMany.mock.calls[0][0].where).toEqual({ category: "MUSEUM" });
  });

  it("combines the city and the category", async () => {
    await call("?city=porto&category=PARK");
    expect(Object.keys(findMany.mock.calls[0][0].where).sort()).toEqual([
      "category",
      "city",
    ]);
  });

  it("answers 500 when the database fails", async () => {
    findMany.mockRejectedValue(new Error("db down"));
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "Failed to fetch places from database",
    });
  });
});

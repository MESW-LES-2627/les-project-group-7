import { describe, it, expect, vi, beforeEach } from "vitest";

const { cityFindUnique, tripCreate, getSession } = vi.hoisted(() => ({
  cityFindUnique: vi.fn(),
  tripCreate: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    city: { findUnique: cityFindUnique },
    trip: { create: tripCreate },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

import { POST } from "./route";

const GOOD = {
  name: "  Weekend in Porto ",
  cityId: "c1",
  startDate: "2099-01-01",
  endDate: "2099-01-03",
};

function call(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://x/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

function created(overrides: Record<string, unknown> = {}) {
  return {
    id: "t1",
    name: "Weekend in Porto",
    cityId: "c1",
    startDate: new Date("2099-01-01T00:00:00Z"),
    endDate: new Date("2099-01-03T00:00:00Z"),
    createdAt: new Date("2026-12-01T10:00:00Z"),
    days: [
      { id: "d1", dayNumber: 1, date: new Date("2099-01-01T00:00:00Z") },
      { id: "d2", dayNumber: 2, date: new Date("2099-01-02T00:00:00Z") },
      { id: "d3", dayNumber: 3, date: new Date("2099-01-03T00:00:00Z") },
    ],
    itinerary: {
      id: "i1",
      mode: "MANUAL",
      budgetLevel: null,
      dayStart: null,
      dayEnd: null,
    },
    ...overrides,
  };
}

// @covers US-E1-01 AC1 AC7
describe("POST /api/trips", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getSession.mockResolvedValue({ user: { id: "u1" } });
    cityFindUnique.mockResolvedValue({ id: "c1", timezone: "Europe/Lisbon" });
    tripCreate.mockResolvedValue(created());
  });

  it("creates the trip for the session user, one day for each date, and answers 201", async () => {
    const res = await call(GOOD);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      id: "t1",
      name: "Weekend in Porto",
      startDate: "2099-01-01",
      endDate: "2099-01-03",
      itinerary: { mode: "MANUAL" },
    });
    expect(body.days.map((d: { date: string }) => d.date)).toEqual([
      "2099-01-01",
      "2099-01-02",
      "2099-01-03",
    ]);
    const data = tripCreate.mock.calls[0][0].data;
    expect(data.userId).toBe("u1");
    expect(data.name).toBe("Weekend in Porto");
    expect(data.days.create).toHaveLength(3);
  });

  it("takes the owner from the session, never from the body", async () => {
    await call({ ...GOOD, userId: "someone-else" });
    expect(tripCreate.mock.calls[0][0].data.userId).toBe("u1");
  });

  it("answers 401 without a session and saves nothing", async () => {
    getSession.mockResolvedValue(null);
    const res = await call(GOOD);
    expect(res.status).toBe(401);
    expect(tripCreate).not.toHaveBeenCalled();
  });

  it("answers 403 for a request from another site", async () => {
    const res = await call(GOOD, { Origin: "http://evil.example" });
    expect(res.status).toBe(403);
    expect(tripCreate).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const res = await call("{nope");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid JSON body" });
  });

  it("answers 400 with one message per wrong field and saves nothing", async () => {
    const res = await call({ name: "", startDate: "x" });

    expect(res.status).toBe(400);
    const { errors, error } = await res.json();
    expect(Object.keys(errors).sort()).toEqual([
      "cityId",
      "endDate",
      "name",
      "startDate",
    ]);
    expect(error).toBe(Object.values(errors)[0]);
    expect(cityFindUnique).not.toHaveBeenCalled();
    expect(tripCreate).not.toHaveBeenCalled();
  });

  it("answers 400 when the city does not exist", async () => {
    cityFindUnique.mockResolvedValue(null);

    const res = await call(GOOD);

    expect(res.status).toBe(400);
    expect((await res.json()).errors.cityId).toBe("This city does not exist");
    expect(tripCreate).not.toHaveBeenCalled();
  });

  it("answers 500 when the trip is saved without its itinerary", async () => {
    tripCreate.mockResolvedValue(created({ itinerary: null }));
    const res = await call(GOOD);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Failed to create the trip" });
  });

  it("answers 500 when the database fails", async () => {
    tripCreate.mockRejectedValue(new Error("db down"));
    const res = await call(GOOD);
    expect(res.status).toBe(500);
  });
});

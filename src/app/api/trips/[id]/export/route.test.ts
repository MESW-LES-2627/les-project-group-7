import { describe, it, expect, vi, beforeEach } from "vitest";

const { requireUser, findFirst, findStops } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findFirst: vi.fn(),
  findStops: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trip: { findFirst },
    itineraryStop: { findMany: findStops },
  },
}));
vi.mock("@/lib/guard", () => ({ requireUser }));

import { GET } from "./route";

function call(tripId = "t1") {
  return GET(new Request(`http://x/api/trips/${tripId}/export`), {
    params: Promise.resolve({ id: tripId }),
  });
}

const TRIP = {
  id: "t1",
  name: "Porto weekend",
  city: { name: "Porto" },
  days: [{ id: "d1", date: new Date("2026-12-20T00:00:00Z") }],
  itinerary: { id: "i1" },
};

const STOP = {
  id: "s1",
  dayId: "d1",
  visitTime: "10:00",
  durationMinutes: 60,
  place: {
    name: "Livraria Lello",
    category: "MONUMENT",
    address: "Rua das Carmelitas 144",
    latitude: 41.1,
    longitude: -8.6,
  },
};

describe("GET /api/trips/[id]/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUser.mockResolvedValue({ ok: true, user: { id: "u1" } });
    findFirst.mockResolvedValue(TRIP);
    findStops.mockResolvedValue([STOP]);
  });

  it("answers with a calendar file that the browser downloads", async () => {
    const response = await call();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/calendar/);
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="porto-weekend.ics"'
    );
    expect(body).toContain("SUMMARY:Livraria Lello");
    expect(body).toContain("DTSTART:20261220T100000");
  });

  it("leaves out the stops without a time", async () => {
    findStops.mockResolvedValue([STOP, { ...STOP, id: "s2", visitTime: null }]);

    const body = await (await call()).text();

    expect(body).toContain("UID:s1@detourist");
    expect(body).not.toContain("UID:s2@detourist");
  });

  it("only reads a trip of the logged-in user", async () => {
    await call();

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t1", userId: "u1" } })
    );
  });

  it("answers 404 for a trip that is missing or not the user's", async () => {
    findFirst.mockResolvedValue(null);

    expect((await call()).status).toBe(404);
  });

  it("answers 401 without a login", async () => {
    requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    expect((await call()).status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("falls back to a plain file name when the trip name has no letters", async () => {
    findFirst.mockResolvedValue({ ...TRIP, name: "日本" });

    expect((await call()).headers.get("content-disposition")).toBe(
      'attachment; filename="itinerary.ics"'
    );
  });
});

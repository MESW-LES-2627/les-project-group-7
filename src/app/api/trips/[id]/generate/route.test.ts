import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUser, generateAndSaveItinerary } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  generateAndSaveItinerary: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (run: (tx: unknown) => unknown) => run({ tx: true }),
  },
}));
vi.mock("@/lib/guard", () => ({ requireUser }));
vi.mock("@/lib/generate-itinerary", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/generate-itinerary")>()),
  generateAndSaveItinerary,
}));

import { POST } from "./route";

const valid = {
  budgetLevel: "€€",
  dayStart: "09:00",
  dayEnd: "20:00",
  types: ["MUSEUM", "PARK"],
};

function call(body: unknown, id = "t1") {
  return POST(
    new Request(`http://x/api/trips/${id}/generate`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );
}

const stop = {
  id: "s1",
  dayId: "d1",
  placeId: "p1",
  position: 1,
  visitTime: "09:00",
  place: {
    id: "p1",
    name: "Museu",
    category: "MUSEUM",
    address: "Rua",
    latitude: 41.1,
    longitude: -8.6,
    priceLevel: null,
    openingHours: null,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  requireUser.mockResolvedValue({ ok: true, user: { id: "u1" } });
  generateAndSaveItinerary.mockResolvedValue({
    ok: true,
    stops: [stop],
    mode: "GENERATED",
    leftOut: [{ id: "p9", name: "Casa da Música" }],
  });
});

// @covers US-E8-01 AC9 AC10 AC11 AC12
describe("POST /api/trips/[id]/generate", () => {
  it("answers 401 without a login and generates nothing", async () => {
    requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    expect((await call(valid)).status).toBe(401);
    expect(generateAndSaveItinerary).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not a JSON object", async () => {
    expect((await call("nope")).status).toBe(400);
    expect((await call("[1]")).status).toBe(400);
    expect(generateAndSaveItinerary).not.toHaveBeenCalled();
  });

  it.each([
    [
      "no budget level (AC10)",
      { ...valid, budgetLevel: undefined },
      "budgetLevel",
    ],
    [
      "a start that is not a time (AC11)",
      { ...valid, dayStart: "25:00" },
      "dayStart",
    ],
    ["a start after the end (AC11)", { ...valid, dayStart: "21:00" }, "dayEnd"],
    ["no type (AC11)", { ...valid, types: [] }, "types"],
  ])(
    "answers 400 with an error and generates nothing for %s",
    async (_name, body, field) => {
      const response = await call(body);

      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.error).toEqual(expect.any(String));
      expect(Object.keys(json.errors)).toContain(field);
      expect(generateAndSaveItinerary).not.toHaveBeenCalled();
    }
  );

  it("generates for the trip of the user with the checked input, and answers the stops and the saved settings", async () => {
    const response = await call({
      ...valid,
      types: ["PARK", "MUSEUM", "PARK"],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      stops: [stop],
      settings: { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" },
      leftOut: [{ id: "p9", name: "Casa da Música" }],
    });
    expect(generateAndSaveItinerary).toHaveBeenCalledWith(
      { tx: true },
      "t1",
      "u1",
      { ...valid, types: ["MUSEUM", "PARK"] },
      expect.objectContaining({
        replace: false,
        generate: expect.any(Function),
      })
    );
  });

  it("passes the confirmation only for `replace: true`", async () => {
    await call({ ...valid, replace: true });
    await call({ ...valid, replace: "true" });

    const flags = generateAndSaveItinerary.mock.calls.map(
      (callArgs) => callArgs[4].replace
    );
    expect(flags).toEqual([true, false]);
  });

  it("answers 409 with the number of stops when the trip has stops and the replacement is not confirmed (AC9)", async () => {
    generateAndSaveItinerary.mockResolvedValue({
      ok: false,
      reason: "HAS_STOPS",
      stopCount: 5,
    });

    const response = await call(valid);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: expect.stringContaining("already has stops"),
      reason: "HAS_STOPS",
      stopCount: 5,
    });
  });

  it("answers 404 for a trip that does not exist or is not the user's", async () => {
    generateAndSaveItinerary.mockResolvedValue({
      ok: false,
      reason: "NO_TRIP",
    });

    expect((await call(valid)).status).toBe(404);
  });

  it("answers 422 when there is no place to plan", async () => {
    generateAndSaveItinerary.mockResolvedValue({
      ok: false,
      reason: "NO_PLACES",
    });

    const response = await call(valid);

    expect(response.status).toBe(422);
    expect((await response.json()).reason).toBe("NO_PLACES");
  });

  it("answers 500 for an error that was not expected, and 409 for a write conflict", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    generateAndSaveItinerary.mockRejectedValueOnce(new Error("boom"));
    expect((await call(valid)).status).toBe(500);

    generateAndSaveItinerary.mockRejectedValueOnce({ code: "P2034" });
    expect((await call(valid)).status).toBe(409);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import type { GenerationInput } from "@/domain/itinerary/generation-input";
import { requestGeneration } from "./request-generation";

const input: GenerationInput = {
  budgetLevel: "€€",
  dayStart: "09:00",
  dayEnd: "20:00",
  types: ["MUSEUM"],
};

function answer(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

afterEach(() => vi.unstubAllGlobals());

// @covers US-E8-01 AC3 AC9 AC11
describe("requestGeneration", () => {
  it("posts the input and the confirmation to the generate route of the trip", async () => {
    const fetchMock = answer(200, {
      stops: [],
      settings: { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" },
    });
    vi.stubGlobal("fetch", fetchMock);

    await requestGeneration("t 1", input, true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/trips/t%201/generate");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ ...input, replace: true });
  });

  it("answers the stops and the saved settings", async () => {
    vi.stubGlobal(
      "fetch",
      answer(200, {
        stops: [{ id: "s1" }],
        settings: { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" },
      })
    );

    expect(await requestGeneration("t1", input, false)).toEqual({
      ok: true,
      stops: [{ id: "s1" }],
      settings: { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" },
      leftOut: [],
    });
  });

  it("answers the wishlist places that fit no day, and ignores a badly shaped entry (AC3)", async () => {
    vi.stubGlobal(
      "fetch",
      answer(200, {
        stops: [],
        settings: { budgetLevel: "€€", dayStart: "09:00", dayEnd: "20:00" },
        leftOut: [{ id: "p1", name: "Serralves" }, { id: 4 }, null],
      })
    );

    const result = await requestGeneration("t1", input, false);

    expect(result).toMatchObject({
      ok: true,
      leftOut: [{ id: "p1", name: "Serralves" }],
    });
  });

  it("answers has-stops with the number of stops when the replacement has to be confirmed (AC9)", async () => {
    vi.stubGlobal(
      "fetch",
      answer(409, { error: "x", reason: "HAS_STOPS", stopCount: 7 })
    );

    expect(await requestGeneration("t1", input, false)).toEqual({
      ok: false,
      kind: "has-stops",
      stopCount: 7,
    });
  });

  it("answers the message and the errors of each field when the input is refused (AC11)", async () => {
    vi.stubGlobal(
      "fetch",
      answer(400, { error: "bad hours", errors: { dayEnd: "bad hours" } })
    );

    expect(await requestGeneration("t1", input, false)).toEqual({
      ok: false,
      kind: "error",
      message: "bad hours",
      errors: { dayEnd: "bad hours" },
    });
  });

  it("answers the message of the server when no place was found", async () => {
    vi.stubGlobal(
      "fetch",
      answer(422, { error: "No place of these types", reason: "NO_PLACES" })
    );

    expect(await requestGeneration("t1", input, false)).toMatchObject({
      ok: false,
      kind: "error",
      message: "No place of these types",
    });
  });

  it("asks to log in again after a 401", async () => {
    vi.stubGlobal("fetch", answer(401, { error: "Log in" }));

    expect(await requestGeneration("t1", input, false)).toMatchObject({
      ok: false,
      kind: "error",
      message: "Your session expired. Log in again.",
    });
  });

  it("answers a message to try again for a network failure or an answer it cannot read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await requestGeneration("t1", input, false)).toMatchObject({
      ok: false,
      kind: "error",
      message: "Could not generate the itinerary. Try again.",
    });

    vi.stubGlobal("fetch", answer(200, { stops: "no" }));
    expect(await requestGeneration("t1", input, false)).toMatchObject({
      ok: false,
      kind: "error",
    });
  });
});

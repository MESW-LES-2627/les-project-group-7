/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useItineraryStops } from "./useItineraryStops";
import type { EditorStop } from "@/domain/itinerary/itinerary-editor";

function stop(
  id: string,
  position: number,
  visitTime: string | null = null,
  dayId = "d1"
): EditorStop {
  return {
    id,
    dayId,
    placeId: `p-${id}`,
    position,
    visitTime,
    durationMinutes: null,
    place: {
      id: `p-${id}`,
      name: `Place ${id}`,
      category: "MUSEUM",
      address: "Rua 1",
      latitude: 41.1,
      longitude: -8.6,
      priceLevel: null,
      openingHours: null,
    },
  };
}

const A = stop("A", 1);
const B = stop("B", 2);
const C = stop("C", 3);

type Call = { url: string; method: string; body: unknown };
type Reply = { status: number; body?: unknown };

let calls: Call[];
let replies: Array<Reply | Promise<Reply>>;
let fetchMock: ReturnType<typeof vi.fn>;

const ok = (stops: EditorStop[]): Reply => ({ status: 200, body: { stops } });
const fail: Reply = { status: 500, body: { error: "x" } };

/** A reply that the test answers by hand. */
function later() {
  let answer: (reply: Reply) => void = () => {};
  const reply = new Promise<Reply>((resolve) => (answer = resolve));
  return { reply, answer };
}

beforeEach(() => {
  calls = [];
  replies = [];
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    });
    const reply = await (replies.shift() ?? ok([A, B, C]));
    return new Response(
      reply.status === 204 ? null : JSON.stringify(reply.body ?? {}),
      { status: reply.status }
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const setup = (initial: EditorStop[] = [A, B, C]) =>
  renderHook(() => useItineraryStops("t1", initial));

const timeOf = (
  result: { current: { stops: EditorStop[] } },
  id: string
): string | null | undefined =>
  result.current.stops.find((item) => item.id === id)?.visitTime;

// @covers US-E4-01 AC15 AC21 AC28 AC29
describe("useItineraryStops: fast", () => {
  it("shows the new time before the request answers, then the stops of the server", async () => {
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup();

    act(() => void result.current.setTime("A", "10:00"));

    expect(timeOf(result, "A")).toBe("10:00");
    expect(result.current.pending).toBe(1);

    await act(async () =>
      slow.answer(ok([{ ...A, visitTime: "10:30" }, B, C]))
    );

    expect(timeOf(result, "A")).toBe("10:30");
    expect(result.current.pending).toBe(0);
  });

  it("predicts the new order of a move at once", () => {
    replies.push(later().reply);
    const { result } = setup();

    act(() => void result.current.move("C", { position: 1 }));

    expect(
      result.current.stops
        .filter((item) => item.dayId === "d1")
        .sort((a, b) => a.position - b.position)
        .map((item) => item.id)
    ).toEqual(["C", "A", "B"]);
  });

  it("removes a stop at once and closes the gap", () => {
    replies.push(later().reply);
    const { result } = setup();

    act(() => void result.current.remove("A"));

    expect(
      result.current.stops.map((item) => [item.id, item.position])
    ).toEqual([
      ["B", 1],
      ["C", 2],
    ]);
  });

  it("shows a new place at the end of the day at once, with a stop of its own until the server answers", async () => {
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup([A]);

    act(
      () =>
        void result.current.add(
          { id: "cafe", name: "Cafe", latitude: 41, longitude: -8 },
          "d1"
        )
    );

    expect(result.current.stops.map((item) => item.place.name)).toEqual([
      "Place A",
      "Cafe",
    ]);

    const created = { ...stop("N", 2), placeId: "cafe" };
    await act(async () => slow.answer(ok([A, created])));

    expect(result.current.stops.map((item) => item.id)).toEqual(["A", "N"]);
    expect(result.current.canUndo).toBe(true);
  });
});

describe("useItineraryStops: serial", () => {
  it("sends the requests one at a time, in the order they were called", async () => {
    const first = later();
    replies.push(first.reply, ok([A, B, C]));
    const { result } = setup();

    act(() => {
      void result.current.setTime("A", "09:00");
      void result.current.setDuration("B", 60);
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/trips/t1/stops/A",
      method: "PATCH",
      body: { visitTime: "09:00" },
    });

    await act(async () => first.answer(ok([A, B, C])));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({
      url: "/api/trips/t1/stops/B",
      body: { durationMinutes: 60 },
    });
  });

  it("goes back to the stops saved after the first when the second fails, and drops the third", async () => {
    const saved = [{ ...A, visitTime: "09:00" }, B, C];
    replies.push(ok(saved), fail);
    const { result } = setup();

    act(() => {
      void result.current.setTime("A", "09:00");
      void result.current.setDuration("B", 60);
      void result.current.setDuration("C", 30);
    });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.stops).toEqual(saved);
    expect(result.current.pending).toBe(0);
    expect(result.current.canUndo).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("reads the stops again when the server says they changed", async () => {
    const fresh = [B, C];
    replies.push({ status: 404, body: { error: "Gone" } }, ok(fresh));
    const { result } = setup();

    act(() => void result.current.setDuration("A", 60));

    await waitFor(() => expect(result.current.stops).toEqual(fresh));
    expect(calls[1]).toMatchObject({
      url: "/api/trips/t1/stops",
      method: "GET",
    });
    expect(result.current.error).not.toBeNull();
  });
});

describe("useItineraryStops: undo", () => {
  it("puts a removed stop back with a POST and a PATCH of its position, and remaps older entries", async () => {
    const afterTime = [{ ...B, visitTime: "09:00" }, A, C].map(
      (item, index) => ({
        ...item,
        position: index + 1,
      })
    );
    const restored = { ...stop("B2", 3, "09:00"), placeId: "p-B" };
    replies.push(
      ok([A, { ...B, visitTime: "09:00" }, C]), // setTime B
      { status: 204 }, // remove B
      ok([A, C, restored]), // POST: at the end
      ok([A, { ...restored, position: 2 }, { ...C, position: 3 }]), // PATCH position
      ok(afterTime) // PATCH of the older entry
    );
    const { result } = setup();

    await act(async () => void (await result.current.setTime("B", "09:00")));
    await act(async () => void (await result.current.remove("B")));
    expect(result.current.stops.map((item) => item.id)).toEqual(["A", "C"]);

    await act(async () => void result.current.undo());
    await waitFor(() => expect(result.current.pending).toBe(0));

    expect(calls[2]).toMatchObject({
      url: "/api/trips/t1/stops",
      method: "POST",
      body: { dayId: "d1", placeId: "p-B", visitTime: "09:00" },
    });
    expect(calls[3]).toMatchObject({
      url: "/api/trips/t1/stops/B2",
      method: "PATCH",
      body: { position: 2 },
    });

    await act(async () => void result.current.undo());
    expect(calls[4]).toMatchObject({
      url: "/api/trips/t1/stops/B2",
      method: "PATCH",
      body: {
        dayId: "d1",
        position: 2,
        visitTime: null,
        durationMinutes: null,
      },
    });
    expect(result.current.canUndo).toBe(false);
  });

  it("undoes the last change, also when Undo is pressed before that change is saved", async () => {
    const savedB = [A, { ...B, visitTime: "09:00" }, C];
    replies.push(ok(savedB));
    const { result } = setup();
    await act(async () => void (await result.current.setTime("B", "09:00")));

    const slow = later();
    replies.push(slow.reply, ok(savedB));
    act(() => {
      void result.current.setTime("C", "10:00");
    });
    // The second change is still on its way: its entry is not in the stack yet
    act(() => result.current.undo());
    await act(async () =>
      slow.answer(
        ok([A, { ...B, visitTime: "09:00" }, { ...C, visitTime: "10:00" }])
      )
    );
    await waitFor(() => expect(result.current.pending).toBe(0));

    expect(calls[2]).toMatchObject({
      url: "/api/trips/t1/stops/C",
      method: "PATCH",
    });
    expect(timeOf(result, "B")).toBe("09:00");
    expect(result.current.canUndo).toBe(true);
  });

  it("takes back the given removal, not a later change that is saved first", async () => {
    replies.push({ status: 204 });
    const { result } = setup();
    await act(async () => void (await result.current.remove("C")));
    const removal = result.current.topEntry()!;

    const slow = later();
    replies.push(slow.reply, ok([A, B, stop("C2", 3)]));
    act(() => {
      void result.current.setTime("B", "09:00");
    });
    act(() => result.current.undo(removal));
    await act(async () => slow.answer(ok([A, { ...B, visitTime: "09:00" }])));
    await waitFor(() => expect(result.current.pending).toBe(0));

    // the removed stop is added again; the move is not sent back
    expect(calls.map((call) => call.method)).toEqual([
      "DELETE",
      "PATCH",
      "POST",
    ]);
    expect(result.current.topEntry()?.kind).toBe("edit");
  });

  it("lets Undo be pressed while the first change is still saving", async () => {
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup();
    act(() => {
      void result.current.setTime("B", "09:00");
    });

    expect(result.current.canUndo).toBe(true);
    await act(async () =>
      slow.answer(ok([A, { ...B, visitTime: "09:00" }, C]))
    );
  });

  it("keeps a second undo and takes back the next change", async () => {
    replies.push(
      ok([A, { ...B, visitTime: "09:00" }, C]),
      ok([A, { ...B, visitTime: "09:00" }, { ...C, visitTime: "10:00" }]),
      ok([A, { ...B, visitTime: "09:00" }, C]),
      ok([A, B, C])
    );
    const { result } = setup();
    await act(async () => void (await result.current.setTime("B", "09:00")));
    await act(async () => void (await result.current.setTime("C", "10:00")));

    act(() => {
      result.current.undo();
      result.current.undo();
    });
    await waitFor(() => expect(result.current.pending).toBe(0));

    expect(calls.map((call) => call.url).slice(2)).toEqual([
      "/api/trips/t1/stops/C",
      "/api/trips/t1/stops/B",
    ]);
    expect(result.current.canUndo).toBe(false);
  });

  it("does nothing on a second undo while one runs", async () => {
    replies.push({ status: 204 }, ok([A, B, C]));
    const { result } = setup();
    await act(async () => void (await result.current.remove("C")));

    const slow = later();
    replies.push(slow.reply);
    act(() => {
      result.current.undo();
      result.current.undo();
    });
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => slow.answer(ok([A, B, stop("C2", 3)])));

    expect(calls).toHaveLength(2);
  });

  it("keeps the entry of an undo that failed, and shows the error", async () => {
    replies.push({ status: 204 }, fail);
    const { result } = setup();
    await act(async () => void (await result.current.remove("C")));

    await act(async () => void result.current.undo());
    await waitFor(() => expect(result.current.error).not.toBeNull());

    expect(result.current.canUndo).toBe(true);
  });

  it("undoes an add by removing the stop", async () => {
    const created = { ...stop("N", 4), placeId: "cafe" };
    replies.push(ok([A, B, C, created]), { status: 204 });
    const { result } = setup();
    await act(
      async () =>
        void (await result.current.add(
          { id: "cafe", name: "Cafe", latitude: 41, longitude: -8 },
          "d1"
        ))
    );

    await act(async () => void result.current.undo());

    expect(calls[1]).toMatchObject({
      url: "/api/trips/t1/stops/N",
      method: "DELETE",
    });
    expect(result.current.stops.map((item) => item.id)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });
});

describe("useItineraryStops: review fixes", () => {
  it("counts the undo of a removal as done when only the position PATCH fails, and says so", async () => {
    const restored = { ...stop("B2", 3), placeId: "p-B" };
    replies.push(
      ok([A, { ...B, visitTime: "09:00" }, C]), // setTime B
      { status: 204 }, // remove B
      ok([A, C, restored]), // POST
      { status: 400, body: { error: "Position refused" } } // PATCH position
    );
    const { result } = setup();
    await act(async () => void (await result.current.setTime("B", "09:00")));
    await act(async () => void (await result.current.remove("B")));

    await act(async () => void result.current.undo());
    await waitFor(() => expect(result.current.pending).toBe(0));

    expect(result.current.error).toMatchObject({
      kind: "undo",
      message: "Position refused",
    });
    expect(result.current.stops.map((item) => item.id)).toContain("B2");

    // Only the older entry is left, and it points at the new id.
    await act(async () => void result.current.undo());
    expect(calls[4]).toMatchObject({ url: "/api/trips/t1/stops/B2" });
    expect(result.current.canUndo).toBe(false);
  });

  it("does not stay stuck when a request throws", async () => {
    // A malformed answer makes the code that reads it throw.
    replies.push({ status: 200, body: { stops: [null] } });
    const { result } = setup();

    act(() => void result.current.setDuration("A", 60));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.pending).toBe(0);

    replies.push(ok([A, B, C]));
    await act(async () => void (await result.current.setDuration("B", 30)));
    expect(calls.at(-1)).toMatchObject({ url: "/api/trips/t1/stops/B" });
  });

  it("ignores the answer of a request that was running when the stops were reset", async () => {
    const created = { ...stop("N", 4), placeId: "cafe" };
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup();
    act(() => {
      void result.current.add(
        { id: "cafe", name: "Cafe", latitude: 41, longitude: -8 },
        "d1"
      );
    });
    act(() => result.current.reset([A]));
    await act(async () => slow.answer(ok([A, B, C, created])));
    await waitFor(() => expect(result.current.pending).toBe(0));

    // the new stops stay, and there is nothing to undo: the add belongs to stops that are gone
    expect(result.current.stops.map((item) => item.id)).toEqual(["A"]);
    expect(result.current.canUndo).toBe(false);
  });

  it("drops the queued actions when the stops are reset, and shows the new stops", async () => {
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup();
    act(() => {
      void result.current.setDuration("A", 60);
      void result.current.setDuration("B", 30);
    });
    await waitFor(() => expect(calls).toHaveLength(1));

    act(() => result.current.reset([C]));
    expect(result.current.pending).toBe(1);
    await act(async () => slow.answer(ok([A, B, C])));

    expect(calls).toHaveLength(1);
    expect(result.current.stops).toEqual([C]);
    expect(result.current.pending).toBe(0);
  });

  it("sends the real id of a stop that was edited or removed before its add answered", async () => {
    const slow = later();
    const created = { ...stop("N", 2), placeId: "cafe" };
    replies.push(slow.reply, ok([A, { ...created, visitTime: "10:00" }]), {
      status: 204,
    });
    const { result } = setup([A]);

    act(() => {
      void result.current.add(
        { id: "cafe", name: "Cafe", latitude: 41, longitude: -8 },
        "d1"
      );
    });
    const tempId = result.current.stops[1].id;
    act(() => {
      void result.current.setTime(tempId, "10:00");
      void result.current.remove(tempId);
    });
    await act(async () => slow.answer(ok([A, created])));
    await waitFor(() => expect(result.current.pending).toBe(0));

    expect(calls[1]).toMatchObject({
      url: "/api/trips/t1/stops/N",
      method: "PATCH",
    });
    expect(calls[2]).toMatchObject({
      url: "/api/trips/t1/stops/N",
      method: "DELETE",
    });
  });

  it("settled waits for the queue and says whether everything was saved", async () => {
    const slow = later();
    replies.push(slow.reply);
    const { result } = setup();
    act(() => void result.current.setDuration("A", 60));

    let outcome: boolean | null = null;
    act(() => void result.current.settled().then((value) => (outcome = value)));
    expect(outcome).toBeNull();
    await act(async () => slow.answer(fail));

    expect(outcome).toBe(false);
  });
});

describe("useItineraryStops: reschedule", () => {
  const D = stop("D", 1, "09:00", "d2");
  const E = stop("E", 2, "15:00", "d2");
  const day2 = [D, E];
  const idsOf = (result: { current: { stops: EditorStop[] } }, dayId: string) =>
    result.current.stops
      .filter((item) => item.dayId === dayId)
      .sort((a, b) => a.position - b.position)
      .map((item) => item.id);

  it("sends one PATCH with the day and the time, and puts the stop among the timed stops of the other day at once", () => {
    replies.push(later().reply);
    const { result } = setup([A, B, C, ...day2]);

    act(
      () =>
        void result.current.reschedule("A", { dayId: "d2", visitTime: "12:00" })
    );

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: "/api/trips/t1/stops/A",
      method: "PATCH",
      body: { dayId: "d2", visitTime: "12:00" },
    });
    expect(timeOf(result, "A")).toBe("12:00");
    expect(idsOf(result, "d2")).toEqual(["D", "A", "E"]);
    expect(idsOf(result, "d1")).toEqual(["B", "C"]);
  });

  it("returns false and sends nothing for an unknown stop or an empty change", async () => {
    const { result } = setup(day2);

    await act(async () => {
      expect(
        await result.current.reschedule("nope", { visitTime: "10:00" })
      ).toBe(false);
      expect(await result.current.reschedule("D", {})).toBe(false);
      expect(await result.current.reschedule("D", { dayId: "d2" })).toBe(false);
      // a field that is present but undefined is not a change either
      expect(
        await result.current.reschedule("D", {
          dayId: "d2",
          visitTime: undefined,
          durationMinutes: undefined,
        })
      ).toBe(false);
    });

    expect(calls).toHaveLength(0);
  });

  it("keeps the stop among the timed stops in time order when only the time changes", () => {
    replies.push(later().reply);
    const { result } = setup(day2);

    act(() => void result.current.reschedule("D", { visitTime: "16:00" }));

    expect(idsOf(result, "d2")).toEqual(["E", "D"]);
    expect(calls[0].body).toEqual({ visitTime: "16:00" });
  });

  it("does not send the day it is already on, so the server puts the time in order", () => {
    replies.push(later().reply);
    const { result } = setup(day2);

    act(
      () =>
        void result.current.reschedule("D", {
          dayId: "d2",
          visitTime: "16:00",
          durationMinutes: 90,
        })
    );

    expect(calls[0].body).toEqual({ visitTime: "16:00", durationMinutes: 90 });
  });

  it("pushes one undo entry that restores day, position, time and duration in one PATCH", async () => {
    const after = [{ ...A, dayId: "d2", position: 2, visitTime: "12:00" }];
    replies.push(ok([B, C, D, ...after, E]), ok([A, B, C, D, E]));
    const { result } = setup([A, B, C, ...day2]);

    await act(
      async () =>
        void (await result.current.reschedule("A", {
          dayId: "d2",
          visitTime: "12:00",
          durationMinutes: 120,
        }))
    );
    expect(result.current.topEntry()).toEqual({
      kind: "edit",
      stopId: "A",
      before: {
        dayId: "d1",
        position: 1,
        visitTime: null,
        durationMinutes: null,
      },
    });

    await act(async () => void result.current.undo());
    await waitFor(() => expect(calls).toHaveLength(2));

    expect(calls[1]).toMatchObject({
      method: "PATCH",
      body: {
        dayId: "d1",
        position: 1,
        visitTime: null,
        durationMinutes: null,
      },
    });
    expect(result.current.canUndo).toBe(false);
  });

  it("goes back to the last saved stops when the request fails", async () => {
    replies.push(fail);
    const { result } = setup([A, B, C, ...day2]);

    await act(
      async () =>
        void (await result.current.reschedule("A", {
          dayId: "d2",
          visitTime: "12:00",
        }))
    );

    expect(result.current.error).not.toBeNull();
    expect(result.current.stops).toEqual([A, B, C, ...day2]);
    expect(result.current.canUndo).toBe(false);
  });

  it("runs in the order of the other actions, and a failure drops the ones queued after it", async () => {
    replies.push(fail);
    const { result } = setup([A, B, C, ...day2]);

    act(() => {
      void result.current.reschedule("A", { visitTime: "10:00" });
      void result.current.setDuration("B", 60);
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());

    expect(calls).toHaveLength(1);
    expect(calls[0].body).toEqual({ visitTime: "10:00" });
    expect(result.current.stops).toEqual([A, B, C, ...day2]);

    replies.push(ok([A, B, C, ...day2]), ok([A, B, C, ...day2]));
    act(() => {
      void result.current.reschedule("A", { visitTime: "10:00" });
      void result.current.setDuration("B", 60);
    });
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[1].body).toEqual({ visitTime: "10:00" });
    expect(calls[2].body).toEqual({ durationMinutes: 60 });
  });
});

import { useCallback, useEffect, useRef, useState } from "react";
import {
  GENERIC_STOP_MESSAGE,
  addStopBody,
  type AddablePlace,
  type EditorStop,
} from "@/domain/itinerary/itinerary-editor";
import {
  moveStop,
  placeNewStop,
  removeStop as removeRule,
  setStopTime,
  type StopPlacement,
} from "@/domain/itinerary/stop-order";
import {
  inverseOf,
  remapStopId,
  type UndoEntry,
} from "@/domain/itinerary/undo-stack";
import {
  addStop,
  fetchStops,
  removeStop,
  updateStop,
  type StopsResult,
  type UpdateStopBody,
} from "@/lib/itinerary-stops";

/** Which kind of action failed, so the page can show the error next to the right place. */
export type StopsErrorKind = "add" | "edit" | "remove" | "undo";

export interface StopsError {
  message: string;
  kind: StopsErrorKind;
}

interface Job {
  kind: StopsErrorKind;
  /** Sends the request (and records what is needed to undo it). Ids are read when it runs. */
  send: () => Promise<StopsResult>;
  done: (saved: boolean) => void;
}

const EDITABLE = ["dayId", "position", "visitTime", "durationMinutes"] as const;

function before(stop: EditorStop) {
  return {
    dayId: stop.dayId,
    position: stop.position,
    visitTime: stop.visitTime,
    durationMinutes: stop.durationMinutes,
  };
}

function unchanged(a: EditorStop, b: EditorStop) {
  return EDITABLE.every((field) => a[field] === b[field]);
}

/** The stops with the new places of the rule applied (a rule gives only the stops that change). */
function placeAll(stops: EditorStop[], changes: StopPlacement[]): EditorStop[] {
  const byId = new Map(changes.map((change) => [change.id, change]));
  return stops.map((stop) => {
    const change = byId.get(stop.id);
    return change
      ? { ...stop, dayId: change.dayId, position: change.position }
      : stop;
  });
}

const alone = (dayId: string) => ({ cityId: "", dayIds: [dayId] });

/** The browser does not know the days or the city: the server decides those, so the rules get only what they check. */
function without(stops: EditorStop[], stopId: string): EditorStop[] {
  const result = removeRule(stops, stopId);
  return result.ok
    ? placeAll(
        stops.filter((stop) => stop.id !== stopId),
        result.changes
      )
    : stops;
}

/**
 * The stops of a trip and what a person does to them (design.md 6.1, step 1). An action shows its
 * result at once, from the same rules the server uses, and is saved in the background, one request
 * after the other. The stops of the server replace the prediction when the last request answers. When
 * one fails, the actions queued after it are dropped and the stops go back to the last saved ones.
 * The actions that were saved can be taken back, newest first. Actions: `add`, `move`, `setTime`,
 * `setDuration`, `reschedule` (day, time and length of a stop in one request), `remove`, `undo`.
 */
export function useItineraryStops(tripId: string, initialStops: EditorStop[]) {
  const [stops, setShown] = useState(initialStops);
  const [error, setError] = useState<StopsError | null>(null);
  const [pending, setPending] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  // The entry that Undo would take back now: a message can tell if its own entry is still the top one.
  const [top, setTop] = useState<UndoEntry | null>(null);

  // What is on screen (predicted), and what the server last confirmed. Refs, so a request that
  // answers late reads the latest values.
  const shown = useRef(initialStops);
  const confirmed = useRef(initialStops);
  const queue = useRef<Job[]>([]);
  const running = useRef(false);
  const stack = useRef<UndoEntry[]>([]);
  // A stop added before the server answers has a temporary id; this maps it to the real one.
  const realIds = useRef(new Map<string, string>());
  const tempCount = useRef(0);
  // `reset` bumps the epoch: an answer for an older epoch belongs to stops that are gone.
  const epoch = useRef(0);
  const failures = useRef(0);
  const waiting = useRef<Array<() => void>>([]);

  const show = useCallback((next: EditorStop[]) => {
    shown.current = next;
    setShown(next);
  }, []);

  const setStack = (next: UndoEntry[]) => {
    stack.current = next;
    setCanUndo(next.length > 0);
    setTop(next.at(-1) ?? null);
  };

  const realId = (id: string) => realIds.current.get(id) ?? id;

  // The page reads the stops again when something else changes the trip (router.refresh): take them.
  // Not while a save is going on: its answer brings the stops of the server.
  useEffect(() => {
    if (running.current || queue.current.length > 0) return;
    confirmed.current = initialStops;
    show(initialStops);
  }, [initialStops, show]);

  async function drain() {
    if (running.current) return;
    running.current = true;

    while (queue.current.length > 0) {
      const job = queue.current.shift() as Job;
      const startedIn = epoch.current;
      let result: StopsResult;
      try {
        result = await job.send();
      } catch {
        result = {
          ok: false,
          message: GENERIC_STOP_MESSAGE,
          reason: null,
          reload: false,
        };
      }

      if (startedIn !== epoch.current) {
        setPending((count) => count - 1);
        job.done(false);
        continue;
      }

      if (result.ok) {
        confirmed.current = result.stops;
        if (queue.current.length === 0) show(result.stops);
        setPending((count) => count - 1);
        job.done(true);
        continue;
      }

      failures.current += 1;
      const dropped = queue.current.splice(0);
      setPending((count) => count - 1 - dropped.length);
      setError({ message: result.message, kind: job.kind });
      show(confirmed.current);
      if (result.reload) {
        const fresh = await fetchStops(tripId);
        if (fresh.ok) {
          confirmed.current = fresh.stops;
          show(fresh.stops);
        }
      }
      job.done(false);
      dropped.forEach((item) => item.done(false));
    }

    running.current = false;
    waiting.current.splice(0).forEach((resolve) => resolve());
  }

  /** Resolves when the queue is empty: true if nothing failed meanwhile. */
  function settled(): Promise<boolean> {
    const failedBefore = failures.current;
    if (!running.current && queue.current.length === 0) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      waiting.current.push(() => resolve(failures.current === failedBefore));
    });
  }

  /** Queues a request. The promise says whether it was saved. */
  function enqueue(
    kind: StopsErrorKind,
    send: () => Promise<StopsResult>
  ): Promise<boolean> {
    setError(null);
    setPending((count) => count + 1);
    return new Promise((done) => {
      queue.current.push({ kind, send, done });
      void drain();
    });
  }

  function edit(
    stopId: string,
    body: UpdateStopBody,
    predicted: EditorStop[]
  ): Promise<boolean> {
    const old = shown.current.find((stop) => stop.id === stopId);
    const startedIn = epoch.current;
    show(predicted);

    return enqueue("edit", async () => {
      const id = realId(stopId);
      const result = await updateStop(tripId, id, body);
      const saved = result.ok && result.stops.find((stop) => stop.id === id);

      // After a reset the stops are others: this change has nothing to be undone from
      if (
        startedIn === epoch.current &&
        old &&
        saved &&
        !unchanged(old, saved)
      ) {
        setStack([
          ...stack.current,
          { kind: "edit", stopId: id, before: before(old) },
        ]);
      }
      return result;
    });
  }

  function add(
    place: AddablePlace,
    dayId: string,
    visitTime: string | null = null
  ): Promise<boolean> {
    const body = addStopBody(dayId, place, visitTime);
    const tempId = `adding-${tempCount.current++}`;
    const startedIn = epoch.current;

    // A place found on OpenStreetMap gets its id from the server: wait for it instead of guessing.
    if (!place.id.startsWith("osm-")) {
      const rule = placeNewStop(
        shown.current,
        alone(dayId),
        { id: place.id, cityId: "" },
        dayId,
        visitTime
      );
      if (rule.ok) {
        const planned: EditorStop = {
          id: tempId,
          dayId,
          placeId: place.id,
          position: rule.position,
          visitTime,
          durationMinutes: null,
          place: {
            id: place.id,
            name: place.name,
            category: place.category ?? "",
            address: place.address ?? "",
            latitude: place.latitude,
            longitude: place.longitude,
            priceLevel: place.priceLevel ?? null,
            openingHours: null,
          },
        };
        show([...placeAll(shown.current, rule.changes), planned]);
      }
    }

    return enqueue("add", async () => {
      const known = new Set(confirmed.current.map((stop) => stop.id));
      const result = await addStop(tripId, body);
      if (!result.ok) return result;

      const created = result.stops.find(
        (stop) => !known.has(stop.id) && stop.dayId === dayId
      );
      // After a reset the stops are others: the new stop is not in them, and Undo must not know it
      if (created && startedIn === epoch.current) {
        realIds.current.set(tempId, created.id);
        show(
          shown.current.map((stop) =>
            stop.id === tempId ? { ...stop, id: created.id } : stop
          )
        );
        setStack([...stack.current, { kind: "add", stopId: created.id }]);
      }
      return result;
    });
  }

  function move(
    stopId: string,
    to: { dayId?: string; position?: number }
  ): Promise<boolean> {
    const stop = shown.current.find((item) => item.id === stopId);
    const toDayId = to.dayId ?? stop?.dayId ?? "";
    const rule = moveStop(
      shown.current,
      alone(toDayId),
      stopId,
      toDayId,
      to.position
    );

    return edit(
      stopId,
      to as UpdateStopBody,
      rule.ok ? placeAll(shown.current, rule.changes) : shown.current
    );
  }

  function setTime(stopId: string, visitTime: string | null): Promise<boolean> {
    const rule = setStopTime(shown.current, stopId, visitTime);
    const timed = shown.current.map((stop) =>
      stop.id === stopId ? { ...stop, visitTime } : stop
    );

    return edit(
      stopId,
      { visitTime },
      rule.ok ? placeAll(timed, rule.changes) : timed
    );
  }

  function setDuration(
    stopId: string,
    minutes: number | null
  ): Promise<boolean> {
    return edit(
      stopId,
      { durationMinutes: minutes },
      shown.current.map((stop) =>
        stop.id === stopId ? { ...stop, durationMinutes: minutes } : stop
      )
    );
  }

  /**
   * A drag or a resize of a block: the day, the time and the length in one request and one undo entry.
   * The day it is already on is not sent, so the server puts the new time in order among the stops of
   * the day (with a day it leaves the order alone).
   */
  function reschedule(
    stopId: string,
    to: {
      dayId?: string;
      visitTime?: string | null;
      durationMinutes?: number | null;
    }
  ): Promise<boolean> {
    const stop = shown.current.find((item) => item.id === stopId);
    const { dayId, ...given } = to;
    // A field that is present but undefined is not a change: it would be an empty body for the server.
    const fields = Object.fromEntries(
      Object.entries(given).filter(([, value]) => value !== undefined)
    ) as typeof given;
    const body = {
      ...(dayId !== undefined && dayId !== stop?.dayId && { dayId }),
      ...fields,
    } as UpdateStopBody;
    // Nothing to send: not a change, so the editor has nothing to announce.
    if (!stop || Object.keys(body).length === 0) return Promise.resolve(false);

    const timed = shown.current.map((item) =>
      item.id === stopId ? { ...item, ...fields } : item
    );
    const rule = body.dayId
      ? moveStop(timed, alone(body.dayId), stopId, body.dayId)
      : fields.visitTime !== undefined
        ? setStopTime(shown.current, stopId, fields.visitTime)
        : null;

    return edit(stopId, body, rule?.ok ? placeAll(timed, rule.changes) : timed);
  }

  function remove(stopId: string): Promise<boolean> {
    const old = shown.current.find((stop) => stop.id === stopId);
    const startedIn = epoch.current;
    show(without(shown.current, stopId));

    return enqueue("remove", async () => {
      const id = realId(stopId);
      const result = await removeStop(tripId, id);
      if (!result.ok) return result;

      if (old && startedIn === epoch.current)
        setStack([...stack.current, { kind: "remove", stop: { ...old, id } }]);
      return { ok: true, stops: without(confirmed.current, id) };
    });
  }

  /** The request that takes an entry back. A removal is put back with a POST (a new id) and a PATCH of its position. */
  async function sendInverse(entry: UndoEntry): Promise<StopsResult> {
    const inverse = inverseOf(entry);

    if (inverse.method === "DELETE") {
      const result = await removeStop(tripId, inverse.stopId);
      return result.ok
        ? { ok: true, stops: without(confirmed.current, inverse.stopId) }
        : result;
    }

    if (inverse.method === "PATCH") {
      return updateStop(tripId, inverse.stopId, inverse.body);
    }

    const { stop } = inverse;
    const known = new Set(confirmed.current.map((item) => item.id));
    const created = await addStop(tripId, {
      ...addStopBody(
        stop.dayId,
        {
          id: stop.placeId,
          name: stop.place.name,
          latitude: stop.place.latitude,
          longitude: stop.place.longitude,
        },
        stop.visitTime
      ),
      durationMinutes: stop.durationMinutes,
    });
    if (!created.ok) return created;

    const back = created.stops.find(
      (item) => !known.has(item.id) && item.placeId === stop.placeId
    );
    if (!back) return created;

    setStack(remapStopId(stack.current, stop.id, back.id));
    if (back.dayId === stop.dayId && back.position === stop.position) {
      return created;
    }

    // The stop is back; if only its place fails, the next read shows it where the server has it.
    const placed = await updateStop(tripId, back.id, {
      position: stop.position,
    });
    if (placed.ok) return placed;
    setError({ message: placed.message, kind: "undo" });
    return created;
  }

  /**
   * Takes back the last change. The entry is read when the queued job runs, not when Undo is pressed:
   * a change that is still being saved pushes its entry only after its answer, and Undo has to take
   * that one back, not an older one. With nothing to take back, the job does nothing.
   * `only` takes back that entry and no other: the Undo of a removal message is about its removal,
   * also when a later change is saved before the job runs.
   */
  function undo(only?: UndoEntry) {
    const startedIn = epoch.current;
    void enqueue("undo", async () => {
      if (startedIn !== epoch.current)
        return { ok: true, stops: confirmed.current };
      const index = only
        ? stack.current.indexOf(only)
        : stack.current.length - 1;
      const entry = stack.current[index];
      if (!entry) return { ok: true, stops: confirmed.current };

      const result = await sendInverse(entry);
      if (result.ok) {
        // Jobs run one at a time, so the entry that was undone is still at its index.
        setStack(stack.current.filter((_, at) => at !== index));
      }
      return result;
    });
  }

  /** Replaces the stops (a generated itinerary): what could be undone is gone. */
  function reset(next: EditorStop[]) {
    epoch.current += 1;
    const dropped = queue.current.splice(0);
    setPending((count) => count - dropped.length);
    dropped.forEach((job) => job.done(false));
    if (!running.current) waiting.current.splice(0).forEach((done) => done());
    confirmed.current = next;
    show(next);
    setStack([]);
  }

  return {
    stops,
    error,
    pending,
    // A change that is still being saved counts: Undo waits for it and takes it back.
    canUndo: canUndo || pending > 0,
    top,
    topEntry: () => stack.current.at(-1) ?? null,
    add,
    move,
    setTime,
    setDuration,
    reschedule,
    remove,
    undo,
    reset,
    settled,
  };
}

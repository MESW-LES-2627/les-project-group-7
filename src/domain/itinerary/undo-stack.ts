import type { EditorStop } from "./itinerary-editor";

/** What one editor action did, with what is needed to take it back. */
export type UndoEntry =
  | { kind: "add"; stopId: string }
  | { kind: "remove"; stop: EditorStop }
  | {
      kind: "edit";
      stopId: string;
      before: Pick<
        EditorStop,
        "dayId" | "position" | "visitTime" | "durationMinutes"
      >;
    };

/** The fields of a stop that a PATCH changes; restoring an edited stop sends all four at once. */
export type RestoreBody = Pick<
  EditorStop,
  "dayId" | "position" | "visitTime" | "durationMinutes"
>;

export type InverseRequest =
  | { method: "DELETE"; stopId: string }
  // The caller re-creates the stop (new id), then PATCHes its position.
  | { method: "POST"; stop: EditorStop }
  | { method: "PATCH"; stopId: string; body: RestoreBody };

export function inverseOf(entry: UndoEntry): InverseRequest {
  switch (entry.kind) {
    case "add":
      return { method: "DELETE", stopId: entry.stopId };
    case "remove":
      return { method: "POST", stop: entry.stop };
    case "edit":
      return { method: "PATCH", stopId: entry.stopId, body: entry.before };
  }
}

/** A re-created stop has a new id: older entries must point at it. */
export function remapStopId(
  stack: readonly UndoEntry[],
  oldId: string,
  newId: string
): UndoEntry[] {
  return stack.map((entry) => {
    if (entry.kind === "remove") {
      return entry.stop.id === oldId
        ? { ...entry, stop: { ...entry.stop, id: newId } }
        : entry;
    }
    return entry.stopId === oldId ? { ...entry, stopId: newId } : entry;
  });
}

import {
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  defaultDurationMinutes,
} from "./duration";
import type { EditorStop } from "./itinerary-editor";

/**
 * The layout rules of the day timetable: where a stop is drawn, in minutes, and how stops that
 * overlap in time share the width. Pure: the component only turns minutes into pixels.
 */

export const SNAP_MINUTES = 15;

const LAST_SLOT_MINUTES = 24 * 60 - SNAP_MINUTES;

/** Minutes since midnight of a time "HH:mm" (a saved visit time or hour limit). */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** A time "HH:mm" of the minutes, kept inside 00:00..23:45 so it is never 24:00. */
export function minutesToTime(minutes: number): string {
  const clamped = Math.min(Math.max(minutes, 0), LAST_SLOT_MINUTES);
  const hours = Math.floor(clamped / 60);
  return `${String(hours).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

export function snapMinutes(minutes: number): number {
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

export interface TimetableBlock {
  stopId: string;
  startMinutes: number;
  durationMinutes: number;
  /** The column of the block inside its overlap group, from 0. */
  lane: number;
  /** The number of columns of the overlap group. */
  lanes: number;
}

/**
 * Places the stops of one day. A stop without a time goes to `withoutTime` (in position order).
 * Stops that overlap in time, one after another, form a group and share its lanes; a stop that
 * starts when another ends does not overlap it.
 */
export function layoutDay(stops: readonly EditorStop[]): {
  blocks: TimetableBlock[];
  withoutTime: EditorStop[];
} {
  const byPosition = [...stops].sort((a, b) => a.position - b.position);
  const withoutTime = byPosition.filter((stop) => stop.visitTime === null);

  const timed = byPosition
    .filter((stop) => stop.visitTime !== null)
    .map((stop) => ({
      stopId: stop.id,
      startMinutes: timeToMinutes(stop.visitTime as string),
      durationMinutes:
        stop.durationMinutes ?? defaultDurationMinutes(stop.place.category),
    }))
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const blocks: TimetableBlock[] = [];
  let group: TimetableBlock[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;

  const closeGroup = () => {
    for (const block of group) block.lanes = laneEnds.length;
    blocks.push(...group);
    group = [];
    laneEnds = [];
  };

  for (const item of timed) {
    if (group.length > 0 && item.startMinutes >= groupEnd) closeGroup();

    // the first lane that is free when this stop starts
    let lane = laneEnds.findIndex((end) => end <= item.startMinutes);
    if (lane === -1) lane = laneEnds.length;

    const end = item.startMinutes + item.durationMinutes;
    laneEnds[lane] = end;
    groupEnd = group.length === 0 ? end : Math.max(groupEnd, end);
    group.push({ ...item, lane, lanes: 1 });
  }
  closeGroup();

  return { blocks, withoutTime };
}

/**
 * The number of each stop of one day, from 1, by place id: the order of the timetable (timed
 * stops by time, then the stops without a time by position). The pins of the map show it.
 */
export function stopNumbers(stops: readonly EditorStop[]): Map<string, number> {
  const { blocks, withoutTime } = layoutDay(stops);
  const byId = new Map(stops.map((stop) => [stop.id, stop.placeId]));
  const placeIds = [
    ...blocks.map((block) => byId.get(block.stopId) as string),
    ...withoutTime.map((stop) => stop.placeId),
  ];
  return new Map(placeIds.map((placeId, index) => [placeId, index + 1]));
}

/**
 * The hours the grid shows: the hour limits, widened for a stop that starts before the start limit
 * or ends after the end limit. `endHour` is the line where the grid ends (at most 24).
 */
export function hourRange(
  stops: readonly EditorStop[],
  limits: { start: string; end: string }
): { startHour: number; endHour: number } {
  let startMinutes = timeToMinutes(limits.start);
  let endMinutes = timeToMinutes(limits.end);
  // an end of 00:00, or one that is not after the start, means the end of the day
  if (endMinutes <= startMinutes) endMinutes = 24 * 60;

  for (const block of layoutDay(stops).blocks) {
    startMinutes = Math.min(startMinutes, block.startMinutes);
    endMinutes = Math.max(
      endMinutes,
      block.startMinutes + block.durationMinutes
    );
  }

  return {
    startHour: Math.floor(startMinutes / 60),
    endHour: Math.min(Math.ceil(endMinutes / 60), 24),
  };
}

// A scale that is not a positive number cannot tell how far a drag went: no move.
function movedMinutes(deltaPx: number, pxPerMinute: number): number {
  return pxPerMinute > 0 && Number.isFinite(pxPerMinute)
    ? deltaPx / pxPerMinute
    : 0;
}

/** The visit time after a vertical drag of `deltaPx`, snapped to 15 minutes. */
export function timeAfterDrag(
  startMinutes: number,
  deltaPx: number,
  pxPerMinute: number
): string {
  return minutesToTime(
    snapMinutes(startMinutes + movedMinutes(deltaPx, pxPerMinute))
  );
}

/** The duration after a resize of `deltaPx`, snapped to 15 minutes, from 15 to 720. */
export function durationAfterResize(
  durationMinutes: number,
  deltaPx: number,
  pxPerMinute: number
): number {
  const snapped = snapMinutes(
    durationMinutes + movedMinutes(deltaPx, pxPerMinute)
  );
  return Math.min(
    Math.max(snapped, MIN_DURATION_MINUTES),
    MAX_DURATION_MINUTES
  );
}

/** What a block is dropped on: a day's grid (`top` is the top edge of the grid, in px) or its Without a time area. */
export type DropOver =
  | { kind: "grid"; dayId: string; top: number }
  | { kind: "without"; dayId: string };

export interface DropTarget {
  dayId: string;
  /** null: the stop has no time. */
  visitTime: string | null;
  /** false when the stop lands on the day and the time it already has. */
  changed: boolean;
}

/**
 * Where a dragged stop ends up. On a grid the time is where the top edge of the block (`blockTop`,
 * the same px space as the grid top) falls, snapped to 15 minutes and kept inside the grid and the
 * day. A time outside the opening hours is a time like any other: the warnings tell about it.
 */
export function dropTarget({
  stop,
  over,
  blockTop,
  startHour,
  pxPerMinute,
}: {
  stop: Pick<EditorStop, "dayId" | "visitTime">;
  over: DropOver | null;
  blockTop: number;
  startHour: number;
  pxPerMinute: number;
}): DropTarget | null {
  if (!over) return null;
  const sameDay = over.dayId === stop.dayId;
  const dropped =
    over.kind === "grid"
      ? startHour * 60 + movedMinutes(blockTop - over.top, pxPerMinute)
      : null;
  // A drop that barely moved keeps the time it had, even one that is not on a 15-minute slot.
  const stays =
    sameDay &&
    dropped !== null &&
    stop.visitTime !== null &&
    Math.abs(dropped - timeToMinutes(stop.visitTime)) < SNAP_MINUTES / 2;
  const visitTime =
    over.kind === "without"
      ? null
      : stays
        ? stop.visitTime
        : minutesToTime(
            Math.max(snapMinutes(dropped as number), startHour * 60)
          );
  return {
    dayId: over.dayId,
    visitTime,
    changed: over.dayId !== stop.dayId || visitTime !== stop.visitTime,
  };
}

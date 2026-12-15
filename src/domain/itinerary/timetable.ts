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

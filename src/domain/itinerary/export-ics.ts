/**
 * The calendar file of a trip (US-S16-01, #101): one event for each stop that has a visit time.
 *
 * A pure function, like the rest of this folder: the route loads the trip and this builds the text.
 *
 * - Times are written as "floating" local times (no zone, no "Z"): 10:00 stays 10:00 in the calendar
 *   of the person, which is what a plan for a city means. Cost: a person who is in another time zone
 *   when they open the file sees the same wall-clock time, not the converted one.
 *   shortcut: no VTIMEZONE block, add one if the team ever wants events fixed to an instant.
 * - A stop without a visit time has no place in a calendar and is left out. The count is returned so
 *   the page can say how many (the team decided this for AC3 of the issue).
 */

import { defaultDurationMinutes } from "./duration";

export interface IcsStop {
  id: string;
  dayId: string;
  /** "HH:mm", or null for a stop that has no time. */
  visitTime: string | null;
  durationMinutes: number | null;
  place: {
    name: string;
    category: string;
    address: string;
    latitude: number;
    longitude: number;
  };
}

export interface IcsInput {
  trip: { id: string; name: string; cityName: string };
  /** The days of the trip with their date as "YYYY-MM-DD". */
  days: { id: string; date: string }[];
  stops: IcsStop[];
  /** The moment of the export, written as DTSTAMP. */
  now: Date;
}

export interface IcsResult {
  ics: string;
  exported: number;
  skipped: number;
}

const MAX_LINE_BYTES = 75;

/** RFC 5545 section 3.3.11: backslash, semicolon, comma and line breaks are written escaped. */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * RFC 5545 section 3.1: a line is at most 75 bytes; a longer one continues on the next line, which
 * starts with one space. It cuts between characters, never inside a multi-byte one.
 */
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  // The continuation lines start with a space, which counts as one of their 75 bytes.
  let limit = MAX_LINE_BYTES;

  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
      limit = MAX_LINE_BYTES - 1;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);

  return parts.join("\r\n ");
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** "20261220T100000" for the date "2026-12-20" and the minute of the day 600. May pass midnight. */
function localStamp(date: string, minuteOfDay: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const moment = new Date(Date.UTC(year, month - 1, day, 0, minuteOfDay));

  return (
    `${moment.getUTCFullYear()}${pad(moment.getUTCMonth() + 1)}${pad(moment.getUTCDate())}` +
    `T${pad(moment.getUTCHours())}${pad(moment.getUTCMinutes())}00`
  );
}

function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function buildIcs({ trip, days, stops, now }: IcsInput): IcsResult {
  const dateOfDay = new Map(days.map((day) => [day.id, day.date]));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DeTourist//Itinerary//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeText(trip.name)}`,
  ];

  let exported = 0;
  for (const stop of stops) {
    const date = dateOfDay.get(stop.dayId);
    if (stop.visitTime === null || date === undefined) {
      continue;
    }

    const [hours, minutes] = stop.visitTime.split(":").map(Number);
    const start = hours * 60 + minutes;
    const duration =
      stop.durationMinutes ?? defaultDurationMinutes(stop.place.category);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${stop.id}@detourist`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${localStamp(date, start)}`,
      `DTEND:${localStamp(date, start + duration)}`,
      `SUMMARY:${escapeText(stop.place.name)}`,
      `LOCATION:${escapeText(stop.place.address)}`,
      `GEO:${stop.place.latitude};${stop.place.longitude}`,
      "END:VEVENT"
    );
    exported += 1;
  }

  lines.push("END:VCALENDAR");

  return {
    ics: lines.map(fold).join("\r\n") + "\r\n",
    exported,
    skipped: stops.length - exported,
  };
}

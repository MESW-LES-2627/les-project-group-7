import { describe, it, expect } from "vitest";
import { buildIcs, type IcsInput, type IcsStop } from "./export-ics";

const NOW = new Date("2026-12-17T10:30:00Z");

function stop(overrides: Partial<IcsStop> = {}): IcsStop {
  return {
    id: "s1",
    dayId: "d1",
    visitTime: "10:00",
    durationMinutes: 90,
    place: {
      name: "Livraria Lello",
      category: "MONUMENT",
      address: "Rua das Carmelitas 144, Porto",
      latitude: 41.1469,
      longitude: -8.6149,
    },
    ...overrides,
  };
}

function input(stops: IcsStop[]): IcsInput {
  return {
    trip: { name: "Porto weekend" },
    days: [
      { id: "d1", date: "2026-12-20" },
      { id: "d2", date: "2026-12-21" },
    ],
    stops,
    now: NOW,
  };
}

/** The unfolded lines of the file, so a test reads a property whatever its length. */
function lines(ics: string): string[] {
  return ics.replace(/\r\n[ ]/g, "").split("\r\n");
}

describe("buildIcs", () => {
  it("makes one event for a stop with a time, in the local time of the city", () => {
    const { ics, exported, skipped } = buildIcs(input([stop()]));

    expect(exported).toBe(1);
    expect(skipped).toBe(0);
    expect(lines(ics)).toEqual(
      expect.arrayContaining([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "UID:s1@detourist",
        "DTSTAMP:20261217T103000Z",
        "DTSTART:20261220T100000",
        "DTEND:20261220T113000",
        "SUMMARY:Livraria Lello",
        "LOCATION:Rua das Carmelitas 144\\, Porto",
        "GEO:41.146900;-8.614900",
        "END:VEVENT",
        "END:VCALENDAR",
      ])
    );
  });

  it("ends every line with CRLF, as the format says", () => {
    const { ics } = buildIcs(input([stop()]));

    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("uses the default duration of the category when the stop has none", () => {
    const { ics } = buildIcs(
      input([stop({ durationMinutes: null, visitTime: "09:00" })])
    );

    // MONUMENT is planned for 60 minutes by default (see defaultDurationMinutes).
    expect(lines(ics)).toContain("DTEND:20261220T100000");
  });

  it("leaves out the stops without a time and counts them", () => {
    const { ics, exported, skipped } = buildIcs(
      input([stop(), stop({ id: "s2", visitTime: null })])
    );

    expect(exported).toBe(1);
    expect(skipped).toBe(1);
    expect(ics).not.toContain("UID:s2@detourist");
  });

  it("puts a stop on the date of its day", () => {
    const { ics } = buildIcs(input([stop({ dayId: "d2" })]));

    expect(lines(ics)).toContain("DTSTART:20261221T100000");
  });

  it("moves the end to the next date when the stop runs past midnight", () => {
    const { ics } = buildIcs(
      input([stop({ visitTime: "23:00", durationMinutes: 120 })])
    );

    expect(lines(ics)).toContain("DTSTART:20261220T230000");
    expect(lines(ics)).toContain("DTEND:20261221T010000");
  });

  it("leaves out a stop whose day is not a day of the trip", () => {
    const { exported, skipped } = buildIcs(input([stop({ dayId: "gone" })]));

    expect(exported).toBe(0);
    expect(skipped).toBe(1);
  });

  it("escapes the characters that have a meaning in the format", () => {
    const { ics } = buildIcs(
      input([
        stop({
          place: {
            name: "Cais; da Ribeira, \\ Porto",
            category: "MONUMENT",
            address: "line one\nline two",
            latitude: 1,
            longitude: 2,
          },
        }),
      ])
    );

    expect(lines(ics)).toContain("SUMMARY:Cais\\; da Ribeira\\, \\\\ Porto");
    expect(lines(ics)).toContain("LOCATION:line one\\nline two");
  });

  it("folds a line longer than 75 bytes and the lines unfold to the original", () => {
    const name = "A".repeat(200);
    const { ics } = buildIcs(
      input([
        stop({
          place: {
            name,
            category: "MONUMENT",
            address: "x",
            latitude: 1,
            longitude: 2,
          },
        }),
      ])
    );

    for (const line of ics.split("\r\n")) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    }
    expect(lines(ics)).toContain(`SUMMARY:${name}`);
  });

  it("never splits a multi-byte character when it folds", () => {
    const name = "é".repeat(100);
    const { ics } = buildIcs(
      input([
        stop({
          place: {
            name,
            category: "MONUMENT",
            address: "x",
            latitude: 1,
            longitude: 2,
          },
        }),
      ])
    );

    for (const line of ics.split("\r\n")) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    }
    expect(lines(ics)).toContain(`SUMMARY:${name}`);
  });

  it("writes the position without an exponent, which the format does not allow", () => {
    const { ics } = buildIcs(
      input([
        stop({
          place: {
            name: "x",
            category: "MONUMENT",
            address: "x",
            latitude: 1e-7,
            longitude: -2,
          },
        }),
      ])
    );

    expect(lines(ics)).toContain("GEO:0.000000;-2.000000");
  });

  it("is still a valid calendar when there is nothing to export", () => {
    const { ics, exported, skipped } = buildIcs(input([]));

    expect(exported).toBe(0);
    expect(skipped).toBe(0);
    expect(lines(ics)).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });

  it("names the calendar after the trip", () => {
    const { ics } = buildIcs(input([]));

    expect(lines(ics)).toContain("X-WR-CALNAME:Porto weekend");
  });
});

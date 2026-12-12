import { describe, expect, it } from "vitest";
import { formatDay } from "./format-date";

describe("formatDay: a date is written the same way on every page (#187, AC4)", () => {
  it("writes the day, the short month and the year", () => {
    expect(formatDay(new Date("2026-11-19T10:00:00.000Z"))).toBe("19 Nov 2026");
  });

  it("keeps the day of the date, whatever the time zone of the server", () => {
    expect(formatDay(new Date("2026-11-19T23:59:00.000Z"))).toBe("19 Nov 2026");
    expect(formatDay(new Date("2026-12-01T00:00:00.000Z"))).toBe("01 Dec 2026");
  });
});

/** A date as "19 Nov 2026", the same on the History page, the reviews and the trips (#187). UTC, so the server's time zone does not move the day. */
export function formatDay(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

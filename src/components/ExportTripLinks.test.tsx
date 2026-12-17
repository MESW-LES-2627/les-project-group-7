import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ExportTripLinks from "./ExportTripLinks";

const render = (untimedStops: number) =>
  renderToStaticMarkup(
    <ExportTripLinks tripId="t1" untimedStops={untimedStops} />
  );

describe("ExportTripLinks", () => {
  it("links to the calendar file and to the printable page", () => {
    const html = render(0);

    expect(html).toContain('href="/api/trips/t1/export"');
    expect(html).toContain("download");
    expect(html).toContain('href="/trips/t1/print"');
  });

  it("says nothing when every stop has a time", () => {
    expect(render(0)).not.toContain("no time");
  });

  it("says how many stops are left out of the calendar file", () => {
    expect(render(1)).toContain("1 stop has no time");
    expect(render(3)).toContain("3 stops have no time");
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { findFirst, findStops, getSession } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findStops: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { trip: { findFirst }, itineraryStop: { findMany: findStops } },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

import PrintPage from "./page";

const TRIP = {
  id: "t1",
  name: "Porto weekend",
  startDate: new Date("2026-12-01T00:00:00Z"),
  endDate: new Date("2026-12-02T00:00:00Z"),
  city: { name: "Porto", country: "Portugal" },
  itinerary: { id: "i1" },
  days: [
    { id: "d2", dayNumber: 2, date: new Date("2026-12-02T00:00:00Z") },
    { id: "d1", dayNumber: 1, date: new Date("2026-12-01T00:00:00Z") },
  ],
};

function stop(
  id: string,
  dayId: string,
  name: string,
  visitTime: string | null,
  durationMinutes: number | null = null
) {
  return {
    id,
    dayId,
    visitTime,
    durationMinutes,
    place: { name, category: "MUSEUM", address: "Rua 1" },
  };
}

const render = async (id = "t1") =>
  renderToStaticMarkup(await PrintPage({ params: Promise.resolve({ id }) }));

beforeEach(() => {
  findFirst.mockReset().mockResolvedValue(TRIP);
  findStops.mockReset().mockResolvedValue([]);
  getSession.mockResolvedValue({ user: { id: "u1" } });
});

describe("PrintPage", () => {
  it("lists the days in order with their stops, times and durations", async () => {
    findStops.mockResolvedValue([
      stop("s1", "d1", "Serralves", "10:00", 120),
      stop("s2", "d1", "Casa da Música", "14:30"),
      stop("s3", "d2", "Ribeira", null),
    ]);

    const html = await render();

    expect(html).toContain("Porto weekend");
    expect(html).toContain("Porto, Portugal");
    expect(html.indexOf("Day 1")).toBeLessThan(html.indexOf("Day 2"));
    expect(html.indexOf("Serralves")).toBeLessThan(
      html.indexOf("Casa da Música")
    );
    expect(html).toContain("10:00");
    expect(html).toContain("2 h");
    // Casa da Música has no duration of its own: the default of a museum, 90 minutes
    expect(html).toContain("1 h 30 min");
    expect(html.indexOf("Casa da Música")).toBeLessThan(
      html.indexOf("Ribeira")
    );
  });

  it("says so when a stop has no time or a day has no stops", async () => {
    findStops.mockResolvedValue([stop("s3", "d2", "Ribeira", null)]);

    const html = await render();

    expect(html).toContain("No time");
    expect(html).toContain("Nothing planned");
  });

  it("has a print button that the printed page hides", async () => {
    const html = await render();

    expect(html).toContain("Print or save as PDF");
    expect(html).toMatch(/class="[^"]*print:hidden/);
  });

  it("only reads a trip of the logged-in user, and it is a 404 for any other", async () => {
    findFirst.mockResolvedValue(null);

    await expect(render()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t1", userId: "u1" } })
    );
  });

  it("sends a visitor without a login to the login page", async () => {
    getSession.mockResolvedValue(null);

    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

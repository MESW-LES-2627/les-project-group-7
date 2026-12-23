import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { placeFindMany, cityFindMany, visitFindMany, getSession, explorer } =
  vi.hoisted(() => ({
    placeFindMany: vi.fn(),
    cityFindMany: vi.fn(),
    visitFindMany: vi.fn(),
    getSession: vi.fn(),
    explorer: vi.fn(),
  }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    place: { findMany: placeFindMany },
    city: { findMany: cityFindMany },
    visit: { findMany: visitFindMany },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
// The map and the trip dialog are client parts with their own tests
vi.mock("@/components/PlaceExplorer", () => ({
  default: (props: unknown) => {
    explorer(props);
    return null;
  },
}));
vi.mock("@/components/CreateTripDialog", () => ({ default: () => null }));

import Home from "./page";

beforeEach(() => {
  vi.resetAllMocks();
  placeFindMany.mockResolvedValue([]);
  cityFindMany.mockResolvedValue([]);
  visitFindMany.mockResolvedValue([]);
  getSession.mockResolvedValue(null);
});

const PLACE = {
  id: "p1",
  cityId: "c1",
  name: "Livraria",
  description: null,
  category: "CULTURE",
  address: null,
  latitude: 41.1,
  longitude: -8.6,
  priceLevel: null,
  osmCharge: "4 EUR",
  averageRating: 4.5,
  reviewCount: 2,
  city: { id: "c1", name: "Porto", country: "Portugal" },
};

describe("Home page (#187, AC5)", () => {
  it("has one main heading for screen readers, hidden on the screen", async () => {
    const html = renderToStaticMarkup(await Home());

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<h1 class="sr-only">Explore places</h1>');
  });

  it("hands the explorer the places, the cities with their place counts and no user when logged out", async () => {
    placeFindMany.mockResolvedValue([PLACE]);
    cityFindMany.mockResolvedValue([
      {
        id: "c1",
        name: "Porto",
        country: "Portugal",
        latitude: 41.15,
        longitude: -8.61,
        _count: { places: 7 },
      },
    ]);

    renderToStaticMarkup(await Home());

    const props = explorer.mock.calls[0][0];
    expect(props.currentUsername).toBeNull();
    expect(props.initialPlaces).toEqual([{ ...PLACE, isVisited: false }]);
    expect(props.initialCities).toEqual([
      {
        id: "c1",
        name: "Porto",
        country: "Portugal",
        latitude: 41.15,
        longitude: -8.61,
        count: 7,
      },
    ]);
    expect(visitFindMany).not.toHaveBeenCalled();
  });

  it("marks the places the logged-in user visited and passes the username as typed", async () => {
    placeFindMany.mockResolvedValue([PLACE, { ...PLACE, id: "p2" }]);
    getSession.mockResolvedValue({
      user: { id: "u1", username: "ana", displayUsername: "Ana" },
    });
    visitFindMany.mockResolvedValue([{ placeId: "p2" }]);

    renderToStaticMarkup(await Home());

    const props = explorer.mock.calls[0][0];
    expect(props.currentUsername).toBe("Ana");
    expect(
      props.initialPlaces.map((p: { id: string; isVisited: boolean }) => [
        p.id,
        p.isVisited,
      ])
    ).toEqual([
      ["p1", false],
      ["p2", true],
    ]);
    expect(visitFindMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      select: { placeId: true },
    });
  });

  it("treats the visitor as logged out when the session cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getSession.mockRejectedValue(new Error("db down"));

    renderToStaticMarkup(await Home());

    expect(explorer.mock.calls[0][0].currentUsername).toBeNull();
  });
});

/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlaceCategory } from "@prisma/client";
import PlaceExplorer, { type PlaceItem } from "./PlaceExplorer";
import type { MapWrapperProps } from "./MapWrapper";
import { forgetExplore } from "@/lib/explore-memory";

const { map } = vi.hoisted(() => ({
  map: { props: null as MapWrapperProps | null },
}));
vi.mock("./MapWrapper", () => ({
  default: (props: MapWrapperProps) => {
    map.props = props;
    return null;
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const CITIES = [
  {
    id: "city-porto",
    name: "Porto",
    country: "Portugal",
    latitude: 41.1579,
    longitude: -8.6291,
    count: 1,
  },
  {
    id: "city-paris",
    name: "Paris",
    country: "France",
    latitude: 48.8566,
    longitude: 2.3522,
    count: 1,
  },
];

const SERRALVES = {
  id: "serralves",
  name: "Serralves",
  category: PlaceCategory.MUSEUM,
  address: "Rua D. João de Castro",
  latitude: 41.159,
  longitude: -8.66,
  averageRating: 4.5,
  reviewCount: 3,
  priceLevel: null,
  cityId: "city-porto",
} as PlaceItem;

const CAFE = {
  osmId: "node/42",
  name: "Cafe Paris",
  category: PlaceCategory.CAFE,
  address: "Rue Cler",
  latitude: 48.8566,
  longitude: 2.3522,
  type: "cafe",
};

const PARIS_CENTER = { latitude: 48.8566, longitude: 2.3522 };

const answer = (body: unknown, ok = true) => ({
  ok,
  json: async () => body,
});

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  forgetExplore();
  fetchMock = vi.fn().mockResolvedValue(answer([]));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <PlaceExplorer
      initialPlaces={[SERRALVES]}
      initialCities={CITIES}
      currentUsername="ana"
    />
  );
});

afterEach(() => {
  forgetExplore();
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlaceExplorer: a pin of the map opens the reviews of its place", () => {
  it("shows the place and loads its reviews", async () => {
    await act(async () => map.props!.onSelectPlace!("serralves"));

    expect((await screen.findByRole("dialog")).textContent).toContain(
      "Serralves"
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/reviews?placeId=serralves&sort=newest"
    );
  });

  it("opens nothing for a pin that is not in the ranking", async () => {
    await act(async () => map.props!.onSelectPlace!("unknown"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/reviews")
    );
  });

  it("updates the ranking with the new rating when a review is posted", async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? answer({
            review: { id: "r1", rating: 5, text: "Loved it", priceLevel: "€€" },
            place: { ...SERRALVES, averageRating: 2.5, reviewCount: 4 },
          })
        : answer([])
    );
    const user = userEvent.setup();
    await act(async () => map.props!.onSelectPlace!("serralves"));
    const dialog = within(await screen.findByRole("dialog"));

    await user.click(screen.getByRole("button", { name: "5 ★" }));
    await user.click(screen.getByRole("button", { name: /^€\s?€$/ }));
    await user.type(dialog.getByRole("textbox"), "Loved it");
    await user.click(screen.getByRole("button", { name: /post review/i }));

    expect(await screen.findByText(/Review submitted/)).toBeTruthy();
    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST"
    )!;
    expect(JSON.parse(post[1].body)).toMatchObject({
      placeId: "serralves",
      rating: 5,
      text: "Loved it",
      priceLevel: "€€",
    });
    expect(screen.getAllByText("2.5").length).toBeGreaterThan(0);
  });
});

describe("PlaceExplorer: a place found on OpenStreetMap", () => {
  async function findCafe() {
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith("/api/osm/search") ? answer([CAFE]) : answer([])
    );
    const user = userEvent.setup();
    const box = screen.getByPlaceholderText(/Search places/);
    await user.type(box, "Cafe Paris{Enter}");
    await user.click(await screen.findByRole("button", { name: /Cafe Paris/ }));
  }

  it("goes on the map as a pin, and the map opens its popup", async () => {
    await findCafe();

    expect(map.props!.places).toContainEqual(
      expect.objectContaining({
        id: "osm-node-42",
        name: "Cafe Paris",
        isDiscovered: true,
        latitude: 48.8566,
        longitude: 2.3522,
      })
    );
    expect(map.props!.selectedCenter).toEqual([48.8566, 2.3522]);
    expect(map.props!.openPin?.placeId).toBe("osm-node-42");
  });

  it("moves the ranking to the nearest city and puts the place in the search box", async () => {
    await findCafe();

    expect(
      screen.getByRole("heading", { level: 2, name: /^Place ranking/ })
        .textContent
    ).toBe("Place ranking in Paris");
    expect(
      (screen.getByPlaceholderText(/Search places/) as HTMLInputElement).value
    ).toBe("Cafe Paris");
  });

  it("stays on the map and in the ranking when the map moves inside its city, and not in another city", async () => {
    const found = {
      ...CAFE,
      id: "osm-node-43",
      name: "Cafe Novo",
      latitude: 41.15,
      longitude: -8.61,
      averageRating: null,
      reviewCount: 0,
      isDiscovered: true,
    };
    const inParis = { ...found, id: "osm-node-44", ...PARIS_CENTER };
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith("/api/osm?") ? answer([found, inParis]) : answer([])
    );

    // The move chooses Porto by itself
    act(() =>
      map.props!.onMapMove!({
        south: 41.14,
        west: -8.62,
        north: 41.16,
        east: -8.6,
      })
    );
    await vi.waitFor(() =>
      expect(map.props!.places!.map((p) => p.id)).toContain("osm-node-43")
    );

    expect(
      screen.getByRole("heading", { level: 2, name: /^Place ranking/ })
        .textContent
    ).toBe("Place ranking in Porto");
    expect(map.props!.places!.map((p) => p.id)).not.toContain("osm-node-44");
    expect(screen.getAllByText("Cafe Novo").length).toBeGreaterThan(0);
  });
});

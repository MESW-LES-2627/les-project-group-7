/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PlaceGrid, { type PlaceGridProps } from "./PlaceGrid";
import type { PlaceItem } from "./PlaceExplorer";

const showMap = vi.fn();
vi.mock("@/lib/show-map", () => ({ showMap: () => showMap() }));
vi.mock("./SavePlaceButtons", () => ({
  default: () => <span>save buttons</span>,
}));

const PLACE: PlaceItem = {
  id: "p1",
  name: "Ribeira",
  category: "MONUMENT",
  address: "Cais da Ribeira",
  description: null,
  latitude: 41.14,
  longitude: -8.61,
  priceLevel: null,
  averageRating: 4.5,
  reviewCount: 1,
};

const props = {
  onPageChange: vi.fn(),
  onSelectMapCenter: vi.fn(),
  onOpenReview: vi.fn(),
};

function setup(overrides: Partial<PlaceGridProps> = {}) {
  render(
    <PlaceGrid
      paginatedPlaces={[PLACE]}
      filteredPlacesCount={1}
      currentPage={1}
      totalPages={1}
      pageSize={18}
      {...props}
      {...overrides}
    />
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// @covers US-B3-01 AC4
describe("PlaceGrid", () => {
  it("says so when no place matches the filters", () => {
    setup({ paginatedPlaces: [] });
    expect(
      screen.getByText("No places found with the current filters.")
    ).toBeTruthy();
  });

  it("links a saved place to its page and shows the address, rating and review count", () => {
    setup();

    expect(
      screen.getByRole("link", { name: "Ribeira" }).getAttribute("href")
    ).toBe("/places/p1");
    expect(screen.getByText("Cais da Ribeira")).toBeTruthy();
    expect(screen.getByText("(1 review)")).toBeTruthy();
  });

  it("shows the description before the address, and a plural review count", () => {
    setup({
      paginatedPlaces: [
        { ...PLACE, description: "Old riverside", reviewCount: 4 },
      ],
    });

    expect(screen.getByText("Old riverside")).toBeTruthy();
    expect(screen.queryByText("Cais da Ribeira")).toBeNull();
    expect(screen.getByText("(4 reviews)")).toBeTruthy();
  });

  it("shows a discovered place as plain text with an OSM badge, and a visited one with Visited", () => {
    setup({
      paginatedPlaces: [{ ...PLACE, isDiscovered: true, isVisited: true }],
    });

    expect(screen.queryByRole("link", { name: "Ribeira" })).toBeNull();
    expect(screen.getByText("Ribeira")).toBeTruthy();
    expect(screen.getByText("OSM")).toBeTruthy();
    expect(screen.getByText("Visited")).toBeTruthy();
  });

  it("centres the map on the place and shows the map", async () => {
    setup();
    await userEvent.click(screen.getByTitle("Center on map"));

    expect(props.onSelectMapCenter).toHaveBeenCalledWith([41.14, -8.61], "p1");
    expect(showMap).toHaveBeenCalledTimes(1);
  });

  it("opens the review for the place", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: /Rate/ }));
    expect(props.onOpenReview).toHaveBeenCalledWith(PLACE);
  });

  it("has no page controls for a single page", () => {
    setup();
    expect(screen.queryByRole("button", { name: /Next/ })).toBeNull();
  });

  it("shows the range and goes to the next and the previous page", async () => {
    setup({ currentPage: 2, totalPages: 3, filteredPlacesCount: 40 });

    expect(screen.getByText(/Showing 19 to 36 of 40 places/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(props.onPageChange).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: /Previous/ }));
    expect(props.onPageChange).toHaveBeenCalledWith(1);
  });

  it("disables Previous on the first page and Next on the last", () => {
    setup({ currentPage: 1, totalPages: 2, filteredPlacesCount: 20 });
    expect(
      (screen.getByRole("button", { name: /Previous/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    cleanup();
    setup({ currentPage: 2, totalPages: 2, filteredPlacesCount: 20 });
    expect(
      (screen.getByRole("button", { name: /Next/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });
});

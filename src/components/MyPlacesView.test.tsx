/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import MyPlacesView from "./MyPlacesView";
import type { SavedPlace } from "@/domain/saved-places/saved-places";

const { savedPlaces, searchParams } = vi.hoisted(() => ({
  savedPlaces: { current: null as unknown },
  searchParams: { current: new URLSearchParams() },
}));

vi.mock("./SavedPlacesProvider", () => ({
  useSavedPlaces: () => savedPlaces.current,
}));
vi.mock("./SavedListsPanel", () => ({
  default: () => <div data-testid="saved-lists" />,
}));
vi.mock("./AddToListButton", () => ({
  default: ({ place }: { place: { name: string } }) => (
    <button type="button">Add to list: {place.name}</button>
  ),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams.current,
}));

const PORTO = { id: "city-porto", name: "Porto", country: "Portugal" };
const PARIS = { id: "city-paris", name: "Paris", country: "France" };

function saved(
  id: string,
  type: SavedPlace["type"],
  city: typeof PORTO
): SavedPlace {
  return {
    type,
    savedAt: "2026-11-10T10:00:00.000Z",
    place: { id, name: `Place ${id}`, category: "MUSEUM", city },
  };
}

function show(entries: SavedPlace[], query = "") {
  searchParams.current = new URLSearchParams(query);
  savedPlaces.current = {
    status: "ready",
    saved: entries,
    isPending: () => false,
    toggle: vi.fn(),
    reload: vi.fn(),
  };
  return render(<MyPlacesView />);
}

const section = (name: RegExp) => screen.getByRole("region", { name });
const names = (region: HTMLElement) =>
  within(region)
    .queryAllByRole("link")
    .map((link) => link.textContent);

const ENTRIES = [
  saved("lello", "WISHLIST", PORTO),
  saved("lello", "BOOKMARK", PORTO),
  saved("serralves", "BOOKMARK", PORTO),
  saved("louvre", "WISHLIST", PARIS),
];

beforeEach(() => {
  searchParams.current = new URLSearchParams();
});
afterEach(() => cleanup());

describe("Saved: the filter by city (#187)", () => {
  it("shows each city with its number of places, a place in both lists counted once, and no All cities", () => {
    show(ENTRIES);

    const filter = screen.getByRole("navigation", { name: "Filter by city" });
    expect(
      within(filter)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["Paris1", "/my-places?city=city-paris"],
      ["Porto2", "/my-places?city=city-porto"],
    ]);
  });

  it("opens on Porto when the address has no city", () => {
    show(ENTRIES);

    expect(
      screen.getByRole("link", { name: /^Porto/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(names(section(/Wishlist/))).toEqual(["Place lello"]);
    expect(names(section(/Bookmarks/))).toEqual([
      "Place lello",
      "Place serralves",
    ]);
  });

  it("opens on the first city by name when nothing is saved in Porto", () => {
    const BERLIN = { id: "city-berlin", name: "Berlin", country: "Germany" };
    show([
      saved("louvre", "WISHLIST", PARIS),
      saved("tor", "WISHLIST", BERLIN),
    ]);

    expect(
      screen.getByRole("link", { name: /^Berlin/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(names(section(/Wishlist/))).toEqual(["Place tor"]);
  });

  it("filters both lists and their counts by the city of the address", () => {
    show(ENTRIES, "city=city-paris");

    expect(
      screen.getByRole("link", { name: /^Paris/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(names(section(/Wishlist/))).toEqual(["Place louvre"]);
    expect(section(/Wishlist/).textContent).toContain("(1)");
    expect(names(section(/Bookmarks/))).toEqual([]);
    expect(section(/Bookmarks/).textContent).toContain("(0)");
  });

  it("says a list is empty in that city, instead of the message for an empty list", () => {
    show(ENTRIES, "city=city-paris");

    expect(screen.getByText("No bookmarks in Paris.")).toBeTruthy();
    expect(screen.queryByText(/You have no bookmarks/)).toBeNull();
  });

  it("opens on Porto for a city of the address that has none of the saved places", () => {
    show(ENTRIES, "city=city-berlin");

    expect(
      screen.getByRole("link", { name: /^Porto/ }).getAttribute("aria-current")
    ).toBe("page");
    expect(screen.queryByRole("link", { name: /^All cities/ })).toBeNull();
  });

  it("shows no filter, and the places of that city, when every saved place is in one city", () => {
    show([saved("louvre", "WISHLIST", PARIS)]);

    expect(
      screen.queryByRole("navigation", { name: "Filter by city" })
    ).toBeNull();
    expect(names(section(/Wishlist/))).toEqual(["Place louvre"]);
  });

  it("shows the city of each place on its row", () => {
    show(ENTRIES, "city=city-paris");

    expect(within(section(/Wishlist/)).getByText(/Paris/)).toBeTruthy();
  });
});

describe("Saved: where each place is (#187)", () => {
  it("says the city once when the address already ends with it", () => {
    const louvre = saved("louvre", "WISHLIST", PARIS);
    louvre.place.address = "Rue de Rivoli, 75001, Paris";
    show([louvre]);

    expect(screen.getByText("Rue de Rivoli, 75001, Paris")).toBeTruthy();
    expect(screen.queryByText(/Paris, Paris/)).toBeNull();
  });
});

describe("Saved: the custom lists (#49)", () => {
  it("shows the lists in the Bookmarks section only, also when it has no places in the city", () => {
    show([saved("louvre", "WISHLIST", PARIS)]);

    expect(
      within(section(/Bookmarks/)).getByTestId("saved-lists")
    ).toBeTruthy();
    expect(within(section(/Wishlist/)).queryByTestId("saved-lists")).toBeNull();
  });
});

describe("Saved: Add to list (#52)", () => {
  it("is on each bookmark, and not on the wishlist, as only a bookmark can go in a list", () => {
    show(ENTRIES);

    expect(
      within(section(/Bookmarks/))
        .getAllByRole("button", { name: /^Add to list/ })
        .map((button) => button.textContent)
    ).toEqual(["Add to list: Place lello", "Add to list: Place serralves"]);
    expect(
      within(section(/Wishlist/)).queryByRole("button", {
        name: /^Add to list/,
      })
    ).toBeNull();
  });
});

describe("Saved: before the list is ready", () => {
  function showState(state: Record<string, unknown>) {
    savedPlaces.current = state;
    return render(<MyPlacesView />);
  }

  it("shows nothing when nobody is logged in, and nothing before the provider is there", () => {
    expect(showState({ status: "logged-out" }).container.innerHTML).toBe("");
    cleanup();

    savedPlaces.current = null;
    expect(render(<MyPlacesView />).container.innerHTML).toBe("");
  });

  it("says the places are loading", () => {
    showState({ status: "loading" });

    expect(screen.getByRole("status").textContent).toBe(
      "Loading your saved places…"
    );
  });

  it("says the places could not be loaded and tries again when asked", () => {
    const reload = vi.fn();
    showState({ status: "error", reload });

    expect(
      screen.getByText("Your saved places could not be loaded.")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("Saved: taking a place off a list", () => {
  function showWith(isPending: boolean) {
    const toggle = vi.fn();
    searchParams.current = new URLSearchParams();
    savedPlaces.current = {
      status: "ready",
      saved: [saved("serralves", "BOOKMARK", PORTO)],
      isPending: () => isPending,
      toggle,
      reload: vi.fn(),
    };
    render(<MyPlacesView />);
    return toggle;
  }

  const remove = () =>
    within(section(/Bookmarks/)).getByRole("button", {
      name: /^Remove .*: Place serralves$/,
    });

  it("removes that place from that list, and moves the focus to the heading of the list", () => {
    const toggle = showWith(false);

    fireEvent.click(remove());

    expect(toggle).toHaveBeenCalledWith(
      expect.objectContaining({ id: "serralves" }),
      "BOOKMARK"
    );
    expect(document.activeElement?.id).toBe("saved-bookmark-heading");
  });

  it("does nothing while the last change of that place is still on its way", () => {
    const toggle = showWith(true);

    fireEvent.click(remove());

    expect(remove().getAttribute("aria-disabled")).toBe("true");
    expect(toggle).not.toHaveBeenCalled();
  });
});

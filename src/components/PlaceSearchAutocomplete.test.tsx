/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import PlaceSearchAutocomplete from "./PlaceSearchAutocomplete";
import type { PlaceItem } from "@/types/place";

const RIBEIRA: PlaceItem = {
  id: "p1",
  name: "Ribeira",
  category: "MONUMENT",
  address: "Cais da Ribeira",
  latitude: 41.14,
  longitude: -8.61,
  priceLevel: null,
  averageRating: 4.5,
  reviewCount: 3,
};
const OSM = {
  osmId: "node/9",
  name: "Livraria Lello",
  category: "MONUMENT",
  address: "Rua das Carmelitas",
  latitude: 41.14,
  longitude: -8.61,
  type: "shop",
};

const onSelectLocalPlace = vi.fn();
const onSelectOsmPlace = vi.fn();
const fetchMock = vi.fn();

function Harness({ disabled = false }: { disabled?: boolean }) {
  const [query, setQuery] = useState("");
  return (
    <div>
      <PlaceSearchAutocomplete
        searchQuery={query}
        onSearchChange={setQuery}
        localPlaces={[
          RIBEIRA,
          { ...RIBEIRA, id: "p2", name: "Sé", address: "Terreiro" },
        ]}
        cityName="Porto"
        onSelectLocalPlace={onSelectLocalPlace}
        onSelectOsmPlace={onSelectOsmPlace}
        disabled={disabled}
      />
      <p>outside</p>
    </div>
  );
}

const box = () => screen.getByRole("textbox");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlaceSearchAutocomplete", () => {
  it("shows nothing for fewer than 2 characters", async () => {
    render(<Harness />);
    await userEvent.type(box(), "r");
    expect(screen.queryByText("In the catalog")).toBeNull();
  });

  it("lists the matching catalog places while typing, without asking OpenStreetMap", async () => {
    render(<Harness />);
    await userEvent.type(box(), "rib");

    expect(screen.getByText("In the catalog")).toBeTruthy();
    expect(screen.getByText("Ribeira")).toBeTruthy();
    expect(screen.queryByText("Sé")).toBeNull();
    expect(screen.getByText("4.5")).toBeTruthy();
    expect(
      screen.getByText("Press Enter to also search OpenStreetMap.")
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("selects a catalog place and closes the list", async () => {
    render(<Harness />);
    await userEvent.type(box(), "rib");

    await userEvent.click(screen.getByRole("button", { name: /Ribeira/ }));

    expect(onSelectLocalPlace).toHaveBeenCalledWith(RIBEIRA);
    expect(screen.queryByText("In the catalog")).toBeNull();
  });

  it("searches OpenStreetMap on Enter, with the city, and selects a result", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([OSM]), { status: 200 })
    );
    render(<Harness />);
    await userEvent.type(box(), "lello{Enter}");

    await screen.findByText("Found on OpenStreetMap");
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "/api/osm/search?q=lello&city=Porto"
    );

    await userEvent.click(
      screen.getByRole("button", { name: /Livraria Lello/ })
    );
    expect(onSelectOsmPlace).toHaveBeenCalledWith(OSM);
  });

  it("does not search on Enter for a query shorter than 2 characters", async () => {
    render(<Harness />);
    await userEvent.type(box(), "l{Enter}");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says nothing was found when neither the catalog nor OpenStreetMap has it", async () => {
    fetchMock.mockResolvedValue(new Response("[]", { status: 200 }));
    render(<Harness />);
    await userEvent.type(box(), "zzz{Enter}");

    expect(await screen.findByText(/No places found for/)).toBeTruthy();
  });

  it("tells the person the search is busy after a 429", async () => {
    fetchMock.mockResolvedValue(new Response("[]", { status: 429 }));
    render(<Harness />);
    await userEvent.type(box(), "lello{Enter}");

    expect(await screen.findByText(/search is busy/)).toBeTruthy();
  });

  it.each([
    ["a server error", () => new Response("x", { status: 500 })],
    [
      "an answer that is not a list",
      () => new Response('{"a":1}', { status: 200 }),
    ],
  ])("shows no results for %s", async (_name, answer) => {
    fetchMock.mockResolvedValue(answer());
    render(<Harness />);
    await userEvent.type(box(), "lello{Enter}");

    expect(await screen.findByText(/No places found for/)).toBeTruthy();
  });

  it("shows no results when the request fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<Harness />);
    await userEvent.type(box(), "lello{Enter}");

    expect(await screen.findByText(/No places found for/)).toBeTruthy();
  });

  it("hides the OpenStreetMap results once the text changes", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([OSM]), { status: 200 })
    );
    render(<Harness />);
    await userEvent.type(box(), "lello{Enter}");
    await screen.findByText("Found on OpenStreetMap");

    await userEvent.type(box(), "x");

    expect(screen.queryByText("Found on OpenStreetMap")).toBeNull();
  });

  it("keeps only the answer to the latest search", async () => {
    let first: (r: Response) => void = () => {};
    fetchMock
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => (first = resolve))
      )
      .mockResolvedValueOnce(new Response("[]", { status: 200 }));
    render(<Harness />);

    await userEvent.type(box(), "lello{Enter}");
    await userEvent.type(box(), "{Enter}"); // second search, answered at once
    await screen.findByText(/No places found for/);
    first(new Response(JSON.stringify([OSM]), { status: 200 })); // the old answer arrives late

    await waitFor(() =>
      expect(screen.queryByText("Found on OpenStreetMap")).toBeNull()
    );
  });

  it("closes the list on a click outside", async () => {
    render(<Harness />);
    await userEvent.type(box(), "rib");
    expect(screen.getByText("In the catalog")).toBeTruthy();

    await userEvent.click(screen.getByText("outside"));

    expect(screen.queryByText("In the catalog")).toBeNull();
  });

  it("opens the list again when the box gets focus", async () => {
    render(<Harness />);
    await userEvent.type(box(), "rib");
    await userEvent.click(screen.getByText("outside"));

    await userEvent.click(box());

    expect(screen.getByText("In the catalog")).toBeTruthy();
  });

  it("is disabled and shows no list when disabled", () => {
    render(<Harness disabled />);
    expect((box() as HTMLInputElement).disabled).toBe(true);
  });
});

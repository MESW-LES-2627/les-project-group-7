/**
 * @vitest-environment jsdom
 */

import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { PlaceCategory } from "@prisma/client";
import { usePlaceFiltering } from "./usePlaceFiltering";
import type { PlaceItem } from "@/types/place";
import { NO_PLACE_FILTERS } from "@/domain/catalog/filters";

const place = (extra: Partial<PlaceItem> = {}): PlaceItem => ({
  id: "place-1",
  name: "Casa da Música",
  category: PlaceCategory.MONUMENT,
  address: "Avenida da Boavista, Porto",
  latitude: 41.16,
  longitude: -8.63,
  averageRating: 4.8,
  reviewCount: 19,
  ...extra,
});

const pinsOf = (places: PlaceItem[], osmPlaces: PlaceItem[] = []) =>
  renderHook(() =>
    usePlaceFiltering({
      places,
      osmPlaces,
      selectedCityId: null,
      filters: NO_PLACE_FILTERS,
      searchQuery: "",
      currentPage: 1,
      pageSize: 10,
    })
  ).result.current.mapPlaces;

describe("usePlaceFiltering: the pins of the map carry the ticket price (US-S11-01)", () => {
  it("gives the pin of a place of the catalog its charge tag, for the popup", () => {
    const [pin] = pinsOf([place({ osmCharge: "8 EUR" })]);

    expect(pin.osmCharge).toBe("8 EUR");
  });

  it("gives the pin of a place found on OpenStreetMap its charge tag too", () => {
    const [pin] = pinsOf([], [place({ id: "osm-1", osmCharge: "4 EUR" })]);

    expect(pin.osmCharge).toBe("4 EUR");
  });
});

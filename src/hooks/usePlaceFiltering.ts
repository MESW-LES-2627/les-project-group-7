import { useMemo } from "react";
import type { PlaceItem } from "@/types/place";
import type { MapPlace } from "@/components/MapComponent";
import {
  filterPlaces,
  sortPlacesByRating,
  type PlaceFilters,
} from "@/domain/catalog/filters";
import { placeMatchesSearch } from "@/domain/catalog/place-search";
import { cityContaining } from "@/domain/osm/city-areas";

/** The city of a place. One found on the map has none saved: it is in the city whose area holds it. */
const cityIdOf = (place: PlaceItem) =>
  place.cityId ?? cityContaining(place.latitude, place.longitude)?.cityId;

interface UsePlaceFilteringProps {
  places: readonly PlaceItem[];
  osmPlaces: readonly PlaceItem[];
  selectedCityId: string | null;
  filters: PlaceFilters;
  searchQuery: string;
  currentPage: number;
  pageSize: number;
}

export function usePlaceFiltering({
  places,
  osmPlaces,
  selectedCityId,
  filters,
  searchQuery,
  currentPage,
  pageSize,
}: UsePlaceFilteringProps) {
  // 1. Single-pass merge of DB places and OSM places
  const allPlaces = useMemo(() => {
    const seenIds = new Set<string>();
    const merged: PlaceItem[] = [];

    for (let i = 0; i < places.length; i++) {
      const place = places[i];
      seenIds.add(place.id);
      merged.push(place);
    }

    for (let i = 0; i < osmPlaces.length; i++) {
      const osmPlace = osmPlaces[i];
      if (!seenIds.has(osmPlace.id)) {
        seenIds.add(osmPlace.id);
        merged.push(osmPlace);
      }
    }

    return merged;
  }, [places, osmPlaces]);

  // 2. Filter by city, search query and domain filters
  const matchingPlaces = useMemo(() => {
    const cityAndSearchMatches = allPlaces.filter((place) => {
      const matchesCity = !selectedCityId || cityIdOf(place) === selectedCityId;
      if (!matchesCity) {
        return false;
      }

      return placeMatchesSearch(place, searchQuery);
    });

    return filterPlaces(cityAndSearchMatches, filters);
  }, [allPlaces, selectedCityId, filters, searchQuery]);

  // 3. The ranking: every matching place, best rating score first, wherever the map is
  const filteredPlaces = useMemo(
    () => sortPlacesByRating(matchingPlaces),
    [matchingPlaces]
  );

  // 4. Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredPlaces.length / pageSize));
  const paginatedPlaces = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredPlaces.slice(startIndex, startIndex + pageSize);
  }, [filteredPlaces, currentPage, pageSize]);

  // 5. Leaflet pins projection
  const mapPlaces: MapPlace[] = useMemo(() => {
    const validPins: MapPlace[] = [];

    for (let i = 0; i < matchingPlaces.length; i++) {
      const p = matchingPlaces[i];
      if (
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        !isNaN(p.latitude) &&
        !isNaN(p.longitude)
      ) {
        validPins.push({
          id: p.id,
          name: p.name,
          category: p.category,
          priceLevel: p.priceLevel ?? null,
          rating: p.averageRating,
          latitude: p.latitude,
          longitude: p.longitude,
          isDiscovered: p.isDiscovered,
        });
      }
    }

    return validPins;
  }, [matchingPlaces]);

  return {
    allPlaces,
    filteredPlaces,
    paginatedPlaces,
    mapPlaces,
    totalPages,
  };
}

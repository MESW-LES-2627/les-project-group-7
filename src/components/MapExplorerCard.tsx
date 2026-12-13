"use client";

/**
 * The card above the ranking: the city buttons, the search box, the category filter and the
 * map. It only shows what it is given and reports changes; the state belongs to PlaceExplorer.
 */

import type { ReactNode } from "react";
import { MapPin, Loader2 } from "lucide-react";
import MapWrapper from "./MapWrapper";
import type { BoundingBox, MapPlace } from "./MapComponent";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import CitySelector, { type CityOption } from "./CitySelector";
import PlaceSearchAutocomplete from "./PlaceSearchAutocomplete";
import type { PlaceItem } from "@/types/place";
import type { OsmSearchResult } from "@/types/search";
import {
  PRICE_LEVELS,
  formatPriceLevel,
  isPriceLevel,
} from "@/domain/reviews/rating";
import {
  NO_PLACE_FILTERS,
  hasPlaceFilters,
  type PlaceFilters,
} from "@/domain/catalog/filters";
import type { PlaceCategory } from "@prisma/client";
import { EXPLORE_MAP_ID } from "@/lib/show-map";

/** The value of "Any" in the filters: a list item cannot have an empty value. */
const ANY = "any";
import type { OpenPinRequest } from "@/lib/open-pin";

export interface CategoryOption {
  label: string;
  value: string;
}

export const CATEGORIES: CategoryOption[] = [
  { label: "All places", value: "ALL" },
  { label: "Monuments", value: "MONUMENT" },
  { label: "Restaurants", value: "RESTAURANT" },
  { label: "Parks", value: "PARK" },
  { label: "Museums", value: "MUSEUM" },
  { label: "Cafes", value: "CAFE" },
  { label: "Bars", value: "BAR" },
  { label: "Other", value: "OTHER" },
];

interface MapExplorerCardProps {
  places: MapPlace[];
  allPlaces?: PlaceItem[];
  selectedCenter: [number, number] | null;
  selectedCityCenter: [number, number] | null;
  /** A new list zooms the map out to show these points (All cities, #187). */
  fitPoints?: [number, number][] | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filters: PlaceFilters;
  onFiltersChange: (filters: PlaceFilters) => void;
  categories?: CategoryOption[];
  isFetchingOsm: boolean;
  cities?: CityOption[];
  selectedCityId?: string | null;
  activeCityName?: string;
  onSelectCity?: (city: CityOption | null) => void;
  onSelectPlace: (placeId: string) => void;
  onFocusPlace: (place: PlaceItem) => void;
  onSelectDiscoveredPlace?: (osmPlace: OsmSearchResult) => void;
  onMapMove: (bounds: BoundingBox) => void;
  /** Where the map opens; the home page gives where it was left (#187). */
  center: [number, number];
  zoom: number;
  onViewChange: (center: [number, number], zoom: number) => void;
  /** On the right of the title: the home page puts "Plan a trip" there (#187). */
  action?: ReactNode;
  /** A place whose pin opens once the map has moved to it (the Map button of the ranking, #187). */
  openPin?: OpenPinRequest | null;
}

export default function MapExplorerCard({
  places,
  allPlaces = [],
  selectedCenter,
  selectedCityCenter,
  fitPoints,
  searchQuery,
  onSearchChange,
  filters,
  onFiltersChange,
  categories = CATEGORIES,
  isFetchingOsm,
  cities,
  selectedCityId,
  activeCityName,
  onSelectCity,
  onSelectPlace,
  onFocusPlace,
  onSelectDiscoveredPlace,
  onMapMove,
  center,
  zoom,
  onViewChange,
  action,
  openPin,
}: MapExplorerCardProps) {
  const activeCategory = filters.category ?? "ALL";
  return (
    <Card id={EXPLORE_MAP_ID}>
      {/* Three rows of controls so the map gets the height (#187): the title with "Plan a trip", the
          cities with the search, the categories with the filters */}
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle as="h2" className="flex items-center gap-2 text-lg">
            <MapPin className="h-5 w-5 text-rose-500" />
            Explore on the map
          </CardTitle>
          {action && <div className="shrink-0">{action}</div>}
        </div>

        <div className="flex flex-col items-stretch gap-2.5 pt-4">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            {cities && cities.length > 0 && onSelectCity && (
              <div className="min-w-0 lg:max-w-[60%] lg:shrink-0">
                <CitySelector
                  cities={cities}
                  selectedCityId={selectedCityId ?? null}
                  onSelectCity={onSelectCity}
                />
              </div>
            )}
            <div className="min-w-0 lg:flex-1">
              <PlaceSearchAutocomplete
                searchQuery={searchQuery}
                onSearchChange={onSearchChange}
                localPlaces={allPlaces}
                cityName={activeCityName}
                onSelectLocalPlace={onFocusPlace}
                onSelectOsmPlace={(osm) => {
                  if (onSelectDiscoveredPlace) {
                    onSelectDiscoveredPlace(osm);
                  }
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((category) => (
              <Button
                key={category.value}
                size="sm"
                variant={
                  activeCategory === category.value ? "default" : "outline"
                }
                onClick={() => {
                  const nextCategory =
                    category.value === "ALL"
                      ? null
                      : (category.value as PlaceCategory);
                  onFiltersChange({
                    ...filters,
                    category: nextCategory,
                  });
                }}
                className="h-7 rounded-full px-3 text-xs"
              >
                {category.label}
              </Button>
            ))}

            {/* Price, rating and Clear stay together, on the right of the categories (#187) */}
            <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label
                  htmlFor="price-level-filter"
                  className="mb-0 text-xs font-medium text-slate-600"
                >
                  Price
                </Label>
                <Select
                  value={filters.priceLevel ?? ANY}
                  onValueChange={(val) =>
                    onFiltersChange({
                      ...filters,
                      priceLevel: isPriceLevel(val) ? val : null,
                    })
                  }
                >
                  <SelectTrigger
                    id="price-level-filter"
                    aria-label="Price level"
                    size="sm"
                    className="w-auto"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any</SelectItem>
                    {PRICE_LEVELS.map((level) => (
                      <SelectItem key={level} value={level}>
                        {formatPriceLevel(level)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5">
                <Label
                  htmlFor="min-rating-filter"
                  className="mb-0 text-xs font-medium text-slate-600"
                >
                  Rating
                </Label>
                <Select
                  value={
                    filters.minRating === null ? ANY : String(filters.minRating)
                  }
                  onValueChange={(val) =>
                    onFiltersChange({
                      ...filters,
                      minRating: val === ANY ? null : Number(val),
                    })
                  }
                >
                  <SelectTrigger
                    id="min-rating-filter"
                    aria-label="Minimum rating"
                    size="sm"
                    className="w-auto"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Any</SelectItem>
                    <SelectItem value="3">3+</SelectItem>
                    <SelectItem value="4">4+</SelectItem>
                    <SelectItem value="4.5">4.5+</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {hasPlaceFilters(filters) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onFiltersChange(NO_PLACE_FILTERS)}
                  className="h-7 rounded-full px-3 text-xs text-slate-600 hover:text-slate-900"
                  aria-label="Clear filters"
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-3 sm:px-6">
        <div className="relative">
          {/* On the map, so it takes no room above it (#187) */}
          {isFetchingOsm && (
            <Badge
              variant="secondary"
              role="status"
              className="pointer-events-none absolute right-3 top-3 z-[1000] animate-pulse gap-1.5 border-indigo-200 bg-indigo-50 text-xs font-normal text-indigo-700 shadow-sm"
            >
              <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
              Loading OpenStreetMap…
            </Badge>
          )}
          <MapWrapper
            places={places}
            center={center}
            zoom={zoom}
            onViewChange={onViewChange}
            compactPopups
            openPin={openPin}
            keepOpenedPin
            selectedCenter={selectedCenter}
            selectedCityCenter={selectedCityCenter}
            fitPoints={fitPoints}
            onSelectPlace={onSelectPlace}
            onMapMove={onMapMove}
            // 440 px on a phone and a tablet; from 1024 px at least 576 px (a laptop sees the first place of
            // the ranking under it), and on a taller window it grows until the first two places show (#187)
            heightClassName="h-[440px] lg:h-[max(576px,calc(100dvh-35rem))]"
          />
        </div>
      </CardContent>
    </Card>
  );
}

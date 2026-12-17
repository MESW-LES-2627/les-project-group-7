"use client";

import { useSearchParams } from "next/navigation";
import { Bookmark, Heart, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { chosenCityId, defaultCityId } from "@/domain/catalog/city-filter";
import FilterLinks from "./FilterLinks";
import SavedListsPanel from "./SavedListsPanel";
import AddToListButton from "./AddToListButton";
import SavedPlaceRow from "./SavedPlaceRow";
import {
  SAVED_PLACE_LABELS,
  SAVED_PLACE_TYPES,
  savedCityCounts,
  savedInCity,
  savedSections,
  type SavedPlaceType,
} from "@/domain/saved-places/saved-places";
import { useSavedPlaces } from "./SavedPlacesProvider";

const SECTION_ICONS: Record<SavedPlaceType, typeof Heart> = {
  WISHLIST: Heart,
  BOOKMARK: Bookmark,
};

/** The city Saved opens on, when the person has saved places there; DeTourist starts from Porto. */
const DEFAULT_CITY_ID = "city-porto";

/** The address of the Saved page with a city chosen, or all cities for null. */
function savedHref(cityId: string | null): string {
  return cityId
    ? `/my-places?${new URLSearchParams({ city: cityId })}`
    : "/my-places";
}

export default function MyPlacesView() {
  const savedPlaces = useSavedPlaces();
  const searchParams = useSearchParams();

  if (!savedPlaces || savedPlaces.status === "logged-out") {
    return null;
  }

  if (savedPlaces.status === "loading") {
    return (
      <p
        role="status"
        className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading your saved places…
      </p>
    );
  }

  if (savedPlaces.status === "error") {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-12 text-center">
        <p className="text-sm text-slate-600">
          Your saved places could not be loaded.
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => void savedPlaces.reload()}
        >
          Try again
        </Button>
      </div>
    );
  }

  // The filter by city (#187): the places are all loaded, so it filters here, with no request
  const cities = savedCityCounts(savedPlaces.saved);
  // Always one city, no "All cities": the one of the address, or Porto, or the first city by name
  const cityId =
    chosenCityId(searchParams.get("city"), cities) ??
    defaultCityId(cities, DEFAULT_CITY_ID);
  const cityName = cities.find((city) => city.id === cityId)?.name;
  const sections = savedSections(savedInCity(savedPlaces.saved, cityId));

  return (
    <>
      <FilterLinks
        options={cities}
        selectedId={cityId}
        hrefFor={savedHref}
        label="Filter by city"
        allLabel="All cities"
        withAll={false}
      />
      {/* Full width (#187): the two lists side by side on a wide screen, one under the other on a small one */}
      <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
        {SAVED_PLACE_TYPES.map((type) => {
          const Icon = SECTION_ICONS[type];
          const labels = SAVED_PLACE_LABELS[type];
          const entries = sections[type];
          const headingId = `saved-${type.toLowerCase()}-heading`;

          return (
            <section key={type} aria-labelledby={headingId} className="min-w-0">
              <h2
                id={headingId}
                tabIndex={-1}
                className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900 focus:outline-none"
              >
                <Icon className="h-5 w-5 text-slate-500" aria-hidden="true" />
                {labels.section}
                <span className="text-sm font-normal text-slate-500">
                  ({entries.length})
                </span>
              </h2>

              {type === "BOOKMARK" && <SavedListsPanel />}

              {entries.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                  {cityName ? labels.emptyIn(cityName) : labels.empty}
                </p>
              ) : (
                <ul
                  role="list"
                  className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {entries.map((entry) => (
                    <SavedPlaceRow
                      key={entry.place.id}
                      place={entry.place}
                      actions={
                        type === "BOOKMARK" && (
                          <AddToListButton place={entry.place} />
                        )
                      }
                      removeLabel={labels.remove}
                      pending={savedPlaces.isPending(entry.place.id, type)}
                      onRemove={() => {
                        // The row goes away at once, so the focus would be lost: move it to the heading of the
                        // section, which also says the new count.
                        document.getElementById(headingId)?.focus();
                        void savedPlaces.toggle(entry.place, entry.type);
                      }}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

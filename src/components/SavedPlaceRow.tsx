"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { MapPin, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCategoryConfig } from "@/domain/catalog/categories";
import { formatAverageRating } from "@/domain/catalog/place-details";
import { placeLocation } from "@/domain/catalog/place-location";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";

interface SavedPlaceRowProps {
  place: SavedPlaceSummary;
  actions?: ReactNode;
  removeLabel: string;
  pending: boolean;
  onRemove: () => void;
}

export default function SavedPlaceRow({
  place,
  actions,
  removeLabel,
  pending,
  onRemove,
}: SavedPlaceRowProps) {
  const category = getCategoryConfig(place.category);
  const location = placeLocation(place.address, place.city?.name);

  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <Link
          href={`/places/${place.id}`}
          className="break-words font-medium text-slate-900 hover:text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:hover:text-indigo-400"
        >
          {place.name}
        </Link>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>{category.label}</span>
          <span className="inline-flex items-center gap-0.5">
            <Star
              className="h-3 w-3 fill-amber-500 text-amber-500"
              aria-hidden="true"
            />
            {formatAverageRating(place.averageRating ?? null)}
          </span>
          {location && (
            <span className="inline-flex min-w-0 items-center gap-0.5">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{location}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (!pending) onRemove();
          }}
          aria-disabled={pending || undefined}
          aria-label={`${removeLabel}: ${place.name}`}
        >
          <X aria-hidden="true" />
          Remove
        </Button>
      </div>
    </li>
  );
}

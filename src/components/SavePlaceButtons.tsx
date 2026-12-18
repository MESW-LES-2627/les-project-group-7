"use client";

/**
 * The wishlist and bookmark buttons of a place. Each one shows if the place is saved
 * with that type and saves or removes it on click. Logged out, they link to the
 * login page instead.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { Bookmark, Heart, type LucideIcon } from "lucide-react";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  SAVED_PLACE_LABELS,
  type SavedPlaceSummary,
  type SavedPlaceType,
} from "@/domain/saved-places/saved-places";
import { useSavedPlaces } from "./SavedPlacesProvider";
import { useSavedLists } from "./SavedListsProvider";
import AddToListMenu from "./AddToListMenu";

const ICONS: Record<SavedPlaceType, LucideIcon> = {
  WISHLIST: Heart,
  BOOKMARK: Bookmark,
};

const SAVED_ICON: Record<SavedPlaceType, string> = {
  WISHLIST: "fill-rose-500 text-rose-500",
  BOOKMARK: "fill-indigo-500 text-indigo-500",
};

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1";

interface SavePlaceButtonsProps {
  place: SavedPlaceSummary & { isDiscovered?: boolean };
  /** `full`: icon and words, for the place page. `compact`: icon only, for lists, cards and the map. */
  variant?: "full" | "compact";
  className?: string;
}

export default function SavePlaceButtons({
  place,
  variant = "compact",
  className,
}: SavePlaceButtonsProps) {
  const savedPlaces = useSavedPlaces();
  const lists = useSavedLists();
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const bookmarkButton = useRef<HTMLButtonElement>(null);

  if (!savedPlaces || place.isDiscovered) {
    return null;
  }

  const compact = variant === "compact";
  const base = cn(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    FOCUS,
    compact ? "h-7 w-7" : "h-9 px-3 text-sm"
  );

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {(["WISHLIST", "BOOKMARK"] as const).map((type) => {
        const Icon = ICONS[type];
        const labels = SAVED_PLACE_LABELS[type];

        if (savedPlaces.status === "logged-out") {
          return (
            <Link
              key={type}
              href="/login"
              aria-label={`Log in to ${labels.add.toLowerCase()}`}
              title="Log in to save places"
              className={cn(
                base,
                "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {!compact && labels.add}
            </Link>
          );
        }

        const saved = savedPlaces.isSaved(place.id, type);
        const pending = savedPlaces.isPending(place.id, type);
        const action = saved ? labels.remove : labels.add;
        const unavailable = savedPlaces.status !== "ready";

        const offerLists = type === "BOOKMARK" && lists !== null;

        const button = (
          <button
            key={type}
            ref={type === "BOOKMARK" ? bookmarkButton : undefined}
            type="button"
            aria-pressed={saved}
            aria-label={compact ? `${action}: ${place.name}` : undefined}
            title={unavailable ? "Saved places are not loaded" : action}
            disabled={unavailable}
            // aria-disabled, not disabled, while the request runs: a disabled button loses the focus and a
            // keyboard user would have to tab from the top of the page again.
            aria-disabled={pending || undefined}
            onClick={async () => {
              if (pending) return;
              if (offerLists && !saved) {
                setListPickerOpen(true);
                const bookmarked = await savedPlaces.toggle(place, type);
                if (!bookmarked) setListPickerOpen(false);
                return;
              }
              void savedPlaces.toggle(place, type);
            }}
            className={cn(
              base,
              saved
                ? "border-slate-300 bg-slate-100 text-slate-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Icon
              className={cn("h-3.5 w-3.5", saved && SAVED_ICON[type])}
              aria-hidden="true"
            />
            {!compact && (saved ? labels.saved : labels.add)}
          </button>
        );

        if (!offerLists) return button;

        return (
          <Popover
            key={type}
            open={listPickerOpen}
            onOpenChange={setListPickerOpen}
          >
            <PopoverAnchor asChild>{button}</PopoverAnchor>
            <PopoverContent
              aria-label={`Add ${place.name} to a list`}
              className="z-[1000] w-72"
              align="start"
              // The button is the anchor and not the trigger, so Radix has nowhere to return the focus to
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                bookmarkButton.current?.focus();
              }}
            >
              <AddToListMenu
                place={place}
                open={listPickerOpen}
                heading="Bookmarked. Add it to a list?"
              />
            </PopoverContent>
          </Popover>
        );
      })}
    </div>
  );
}

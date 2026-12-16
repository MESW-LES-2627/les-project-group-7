"use client";

import { useState } from "react";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";
import AddToListMenu from "./AddToListMenu";
import { useSavedLists } from "./SavedListsProvider";
import { useSavedPlaces } from "./SavedPlacesProvider";

interface AddToListButtonProps {
  place: SavedPlaceSummary;
  variant?: "full" | "compact";
  className?: string;
}

export default function AddToListButton({
  place,
  variant = "compact",
  className,
}: AddToListButtonProps) {
  const lists = useSavedLists();
  const savedPlaces = useSavedPlaces();
  const [open, setOpen] = useState(false);

  if (!lists || !savedPlaces || savedPlaces.status === "logged-out") {
    return null;
  }

  const compact = variant === "compact";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={compact ? `Add to list: ${place.name}` : undefined}
          title="Add to list"
          className={cn(!compact && "h-9 px-3 text-sm", className)}
        >
          <ListPlus aria-hidden="true" />
          {compact ? (
            <span className="sr-only sm:not-sr-only">Lists</span>
          ) : (
            "Add to list"
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        aria-label={`Add ${place.name} to a list`}
        className="z-[1000] w-72"
        align="end"
      >
        <AddToListMenu place={place} open={open} heading="Add to list" />
      </PopoverContent>
    </Popover>
  );
}

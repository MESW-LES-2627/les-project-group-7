"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listIdsWithPlace } from "@/domain/saved-places/saved-lists";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";
import { useSavedLists } from "./SavedListsProvider";
import { useSavedPlaces } from "./SavedPlacesProvider";

interface AddToListMenuProps {
  place: SavedPlaceSummary;
  open: boolean;
  heading: string;
}

export default function AddToListMenu({
  place,
  open,
  heading,
}: AddToListMenuProps) {
  const lists = useSavedLists();
  const savedPlaces = useSavedPlaces();
  const [message, setMessage] = useState("");

  const ensureLists = lists?.ensureLists;
  useEffect(() => {
    if (!open) return;
    setMessage("");
    ensureLists?.();
  }, [open, ensureLists]);

  const status = lists?.state.status;
  const listIds = lists?.state.lists.map((list) => list.id).join(",");
  const loadEntries = lists?.loadEntries;
  useEffect(() => {
    if (!open || status !== "ready" || !listIds || !loadEntries) return;
    for (const listId of listIds.split(",")) loadEntries(listId);
  }, [open, status, listIds, loadEntries]);

  if (!lists) return null;

  const { state } = lists;
  const loadingLists = state.status === "idle" || state.status === "loading";
  const loadingEntries = state.lists.some(
    (list) => state.entries[list.id]?.status !== "ready"
  );
  const inLists = listIdsWithPlace(state, place.id);
  const bookmarked = savedPlaces?.isSaved(place.id, "BOOKMARK") ?? false;

  async function change(listId: string, add: boolean) {
    if (!lists) return;
    setMessage("");
    const result = add
      ? await lists.addPlace(listId, place)
      : await lists.removePlace(listId, place.id);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <>
      <p className="mb-2 text-sm font-semibold text-slate-900">{heading}</p>

      {loadingLists && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-slate-500"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your lists…
        </p>
      )}

      {state.status === "error" && (
        <div className="text-sm text-slate-600">
          <p>{state.message}</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => void lists.reload()}
          >
            Try again
          </Button>
        </div>
      )}

      {state.status === "ready" && state.lists.length === 0 && (
        <p className="text-sm text-slate-600">
          You have no lists yet.{" "}
          <Link
            href="/my-places"
            className="font-medium text-indigo-600 hover:underline"
          >
            Make one on Saved
          </Link>
          .
        </p>
      )}

      {state.status === "ready" && state.lists.length > 0 && (
        <>
          <ul role="list" className="max-h-64 space-y-1 overflow-y-auto">
            {state.lists.map((list) => {
              const ready = state.entries[list.id]?.status === "ready";
              const pending = lists.isEntryPending(list.id, place.id);
              const checked = inLists.has(list.id);
              const inputId = `add-to-list-${place.id}-${list.id}`;

              return (
                <li key={list.id} className="flex items-center gap-2">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    disabled={!ready}
                    aria-disabled={pending || undefined}
                    onChange={() => {
                      if (!pending) void change(list.id, !checked);
                    }}
                    className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                  />
                  <label
                    htmlFor={inputId}
                    className="min-w-0 flex-1 break-words text-sm text-slate-800"
                  >
                    {list.name}
                  </label>
                  {(pending || !ready) && (
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ul>

          {!bookmarked && (
            <p className="mt-2 text-xs text-slate-500">
              Adding it to a list bookmarks it too.
            </p>
          )}
          {loadingEntries && (
            <p role="status" className="sr-only">
              Loading which lists have this place…
            </p>
          )}
        </>
      )}

      {message && (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {message}
        </p>
      )}
    </>
  );
}

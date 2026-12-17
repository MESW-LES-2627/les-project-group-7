"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import {
  entryKey,
  initialSavedListsState,
  savedListsReducer,
  type SavedListsState,
} from "@/domain/saved-places/saved-lists";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";
import {
  addListEntry,
  createList,
  deleteList,
  fetchListEntries,
  fetchLists,
  removeListEntry,
  renameList,
  type ListDeleteResult,
  type ListResult,
} from "@/lib/saved-lists";
import { useSavedPlaces } from "./SavedPlacesProvider";

type ChangeResult = { ok: true } | { ok: false; message: string };

interface SavedListsContextValue {
  state: SavedListsState;

  ensureLists: () => void;
  reload: () => Promise<void>;
  create: (name: string) => Promise<ListResult>;
  rename: (id: string, name: string) => Promise<ListResult>;
  remove: (id: string) => Promise<ListDeleteResult>;

  loadEntries: (listId: string, force?: boolean) => void;

  addPlace: (listId: string, place: SavedPlaceSummary) => Promise<ChangeResult>;
  removePlace: (listId: string, placeId: string) => Promise<ChangeResult>;
  isEntryPending: (listId: string, placeId: string) => boolean;
}

type EntriesReads = Record<string, { asked: number; changes: number }>;

function readOf(reads: EntriesReads, listId: string) {
  return (reads[listId] ??= { asked: 0, changes: 0 });
}

const SavedListsContext = createContext<SavedListsContextValue | null>(null);

export function useSavedLists(): SavedListsContextValue | null {
  return useContext(SavedListsContext);
}

export default function SavedListsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(
    savedListsReducer,
    initialSavedListsState
  );
  const savedPlaces = useSavedPlaces();

  const stateRef = useRef(state);
  stateRef.current = state;
  const savedPlacesRef = useRef(savedPlaces);
  savedPlacesRef.current = savedPlaces;
  // The answer of an entries request counts only if it is the last one asked for that list and no add or removal
  // finished since it started: an older answer would bring back a place that was removed, or drop one that was added.
  const entriesReads = useRef<EntriesReads>({});
  const reload = useCallback(async () => {
    dispatch({ type: "load" });
    const result = await fetchLists();
    dispatch(
      result.ok
        ? { type: "loaded", lists: result.lists }
        : { type: "load-failed", message: result.message }
    );
  }, []);

  const ensureLists = useCallback(() => {
    if (stateRef.current.status === "idle") void reload();
  }, [reload]);

  const create = useCallback(async (name: string) => {
    const result = await createList(name);
    if (result.ok) dispatch({ type: "created", list: result.list });
    return result;
  }, []);

  const rename = useCallback(async (id: string, name: string) => {
    const result = await renameList(id, name);
    if (result.ok) dispatch({ type: "renamed", list: result.list });
    return result;
  }, []);

  const remove = useCallback(async (id: string) => {
    const result = await deleteList(id);
    if (result.ok) dispatch({ type: "deleted", id });
    return result;
  }, []);

  const loadEntries = useCallback((listId: string, force = false) => {
    const current = stateRef.current.entries[listId]?.status;
    if (!force && (current === "ready" || current === "loading")) return;

    const read = readOf(entriesReads.current, listId);
    const ask = ++read.asked;
    const changesBefore = read.changes;

    dispatch({ type: "entries-load", listId });
    void fetchListEntries(listId).then((result) => {
      if (ask !== read.asked) return; // a newer request answers for this list
      if (result.ok && read.changes !== changesBefore) {
        loadEntries(listId, true); // a change finished meanwhile: this answer is old
        return;
      }
      dispatch(
        result.ok
          ? { type: "entries-loaded", listId, entries: result.entries }
          : { type: "entries-failed", listId }
      );
    });
  }, []);

  const addPlace = useCallback(
    async (listId: string, place: SavedPlaceSummary): Promise<ChangeResult> => {
      if (stateRef.current.pending.includes(entryKey(listId, place.id))) {
        return { ok: true };
      }

      const saved = savedPlacesRef.current;
      // The bookmark is shown as saved while it is still being sent: the list entry would reach the server before it
      if (saved?.isPending(place.id, "BOOKMARK")) {
        return {
          ok: false,
          message: "The bookmark is still being saved. Try again in a moment.",
        };
      }

      let bookmarkedNow = false;
      if (saved && !saved.isSaved(place.id, "BOOKMARK")) {
        const bookmarked = await saved.toggle(place, "BOOKMARK");
        if (!bookmarked) {
          return {
            ok: false,
            message: "Could not bookmark the place, so it was not added.",
          };
        }
        bookmarkedNow = true;
      }

      dispatch({ type: "entry-started", listId, placeId: place.id });
      const result = await addListEntry(listId, place.id);
      readOf(entriesReads.current, listId).changes += 1;

      if (result.ok) {
        dispatch({ type: "entry-added", entry: result.entry });
        return { ok: true };
      }

      dispatch({ type: "entry-failed", listId, placeId: place.id });
      if (result.reason === "ALREADY_IN_LIST") {
        loadEntries(listId, true);
        return { ok: true };
      }
      return {
        ok: false,
        message: bookmarkedNow
          ? `${result.message} The place was bookmarked.`
          : result.message,
      };
    },
    [loadEntries]
  );

  const removePlace = useCallback(
    async (listId: string, placeId: string): Promise<ChangeResult> => {
      if (stateRef.current.pending.includes(entryKey(listId, placeId))) {
        return { ok: true };
      }

      dispatch({ type: "entry-started", listId, placeId });
      const result = await removeListEntry(listId, placeId);
      readOf(entriesReads.current, listId).changes += 1;
      dispatch(
        result.ok
          ? { type: "entry-removed", listId, placeId }
          : { type: "entry-failed", listId, placeId }
      );
      return result;
    },
    []
  );

  // Only a place that this page saw bookmarked and no longer sees leaves the lists. A place that the saved places
  // read never had (an old read, another tab) keeps the entries the server gave.
  const bookmarkedBefore = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!savedPlaces || savedPlaces.status !== "ready") return;

    const now = new Set(
      savedPlaces.saved
        .filter((entry) => entry.type === "BOOKMARK")
        .map((entry) => entry.place.id)
    );
    // A bookmark that is being removed is still a bookmark until the server answers
    for (const placeId of bookmarkedBefore.current) {
      if (savedPlaces.isPending(placeId, "BOOKMARK")) now.add(placeId);
    }
    const gone = [...bookmarkedBefore.current].filter(
      (placeId) => !now.has(placeId)
    );
    bookmarkedBefore.current = now;
    if (gone.length > 0)
      dispatch({ type: "places-unbookmarked", placeIds: gone });
  }, [savedPlaces]);

  const value = useMemo<SavedListsContextValue>(
    () => ({
      state,
      ensureLists,
      reload,
      create,
      rename,
      remove,
      loadEntries,
      addPlace,
      removePlace,
      isEntryPending: (listId, placeId) =>
        state.pending.includes(entryKey(listId, placeId)),
    }),
    [
      state,
      ensureLists,
      reload,
      create,
      rename,
      remove,
      loadEntries,
      addPlace,
      removePlace,
    ]
  );

  return (
    <SavedListsContext.Provider value={value}>
      {children}
    </SavedListsContext.Provider>
  );
}

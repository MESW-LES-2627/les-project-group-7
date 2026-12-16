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
  unbookmarkedPlaces,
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

    dispatch({ type: "entries-load", listId });
    void fetchListEntries(listId).then((result) =>
      dispatch(
        result.ok
          ? { type: "entries-loaded", listId, entries: result.entries }
          : { type: "entries-failed", listId }
      )
    );
  }, []);

  const addPlace = useCallback(
    async (listId: string, place: SavedPlaceSummary): Promise<ChangeResult> => {
      if (stateRef.current.pending.includes(entryKey(listId, place.id))) {
        return { ok: true };
      }

      const saved = savedPlacesRef.current;
      if (saved && !saved.isSaved(place.id, "BOOKMARK")) {
        const bookmarked = await saved.toggle(place, "BOOKMARK");
        if (!bookmarked) {
          return {
            ok: false,
            message: "Could not bookmark the place, so it was not added.",
          };
        }
      }

      dispatch({ type: "entry-started", listId, placeId: place.id });
      const result = await addListEntry(listId, place.id);

      if (result.ok) {
        dispatch({ type: "entry-added", entry: result.entry });
        return { ok: true };
      }

      dispatch({ type: "entry-failed", listId, placeId: place.id });
      if (result.reason === "ALREADY_IN_LIST") {
        loadEntries(listId, true);
        return { ok: true };
      }
      return { ok: false, message: result.message };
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
      dispatch(
        result.ok
          ? { type: "entry-removed", listId, placeId }
          : { type: "entry-failed", listId, placeId }
      );
      return result;
    },
    []
  );

  useEffect(() => {
    if (!savedPlaces || savedPlaces.status !== "ready") return;

    const gone = unbookmarkedPlaces(
      state,
      (placeId) =>
        savedPlaces.isSaved(placeId, "BOOKMARK") ||
        savedPlaces.isPending(placeId, "BOOKMARK")
    );
    if (gone.length > 0)
      dispatch({ type: "places-unbookmarked", placeIds: gone });
  }, [savedPlaces, state]);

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

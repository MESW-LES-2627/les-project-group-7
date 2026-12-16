import { removePlaceFromList } from "./list-entries";
import type { SavedPlaceSummary } from "./saved-places";

export interface SavedList {
  id: string;
  name: string;
  createdAt: string;
}

export interface ListEntry {
  id: string;
  listId: string;
  placeId: string;
  addedAt: string;
  place: SavedPlaceSummary;
}

export interface ListEntriesState {
  status: "loading" | "ready" | "error";
  entries: ListEntry[];
}

export interface SavedListsState {
  status: "idle" | "loading" | "ready" | "error";
  lists: SavedList[];
  message: string | null;

  entries: Record<string, ListEntriesState>;

  pending: string[];
}

export type SavedListsAction =
  | { type: "load" }
  | { type: "loaded"; lists: SavedList[] }
  | { type: "load-failed"; message: string }
  | { type: "created"; list: SavedList }
  | { type: "renamed"; list: SavedList }
  | { type: "deleted"; id: string }
  | { type: "entries-load"; listId: string }
  | { type: "entries-loaded"; listId: string; entries: ListEntry[] }
  | { type: "entries-failed"; listId: string }
  | { type: "entry-started"; listId: string; placeId: string }
  | { type: "entry-added"; entry: ListEntry }
  | { type: "entry-removed"; listId: string; placeId: string }
  | { type: "entry-failed"; listId: string; placeId: string }
  | { type: "places-unbookmarked"; placeIds: string[] };

export const initialSavedListsState: SavedListsState = {
  status: "idle",
  lists: [],
  message: null,
  entries: {},
  pending: [],
};

export function entryKey(listId: string, placeId: string): string {
  return `${listId}:${placeId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSavedList(value: unknown): SavedList | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string"
  ) {
    return null;
  }

  return {
    id: value.id,
    name: value.name,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
  };
}

export function parseSavedLists(body: unknown): SavedList[] | null {
  if (!Array.isArray(body)) {
    return null;
  }

  return body
    .map(parseSavedList)
    .filter((list): list is SavedList => list !== null);
}

const optionalText = (value: unknown) =>
  typeof value === "string" ? value : null;
const optionalNumber = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function parseListEntry(value: unknown): ListEntry | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.listId !== "string" ||
    typeof value.placeId !== "string" ||
    !isRecord(value.place)
  ) {
    return null;
  }

  const { place } = value;
  const name = place.name;
  if (typeof name !== "string") return null;
  const city = isRecord(place.city) ? place.city : null;

  return {
    id: value.id,
    listId: value.listId,
    placeId: value.placeId,
    addedAt: optionalText(value.addedAt) ?? "",
    place: {
      id: value.placeId,
      name,
      category: optionalText(place.category) ?? "OTHER",
      address: optionalText(place.address),
      averageRating: optionalNumber(place.averageRating),
      reviewCount: optionalNumber(place.reviewCount) ?? 0,
      priceLevel: optionalText(place.priceLevel),
      city:
        city &&
        typeof city.name === "string" &&
        typeof city.country === "string"
          ? {
              ...(typeof city.id === "string" ? { id: city.id } : {}),
              name: city.name,
              country: city.country,
            }
          : null,
    },
  };
}

export function parseListEntries(body: unknown): ListEntry[] | null {
  if (!Array.isArray(body)) {
    return null;
  }

  return body
    .map(parseListEntry)
    .filter((entry): entry is ListEntry => entry !== null);
}

export function listIdsWithPlace(
  state: SavedListsState,
  placeId: string
): Set<string> {
  return new Set(
    Object.entries(state.entries)
      .filter(([, list]) =>
        list.entries.some((entry) => entry.placeId === placeId)
      )
      .map(([listId]) => listId)
  );
}

export function unbookmarkedPlaces(
  state: SavedListsState,
  isBookmarked: (placeId: string) => boolean
): string[] {
  const placeIds = new Set(
    Object.values(state.entries).flatMap((list) =>
      list.entries.map((entry) => entry.placeId)
    )
  );
  return [...placeIds].filter((placeId) => !isBookmarked(placeId));
}

function withoutPending(
  state: SavedListsState,
  listId: string,
  placeId: string
) {
  const key = entryKey(listId, placeId);
  return state.pending.filter((item) => item !== key);
}

function updateEntries(
  state: SavedListsState,
  listId: string,
  update: (entries: ListEntry[]) => ListEntry[]
): Record<string, ListEntriesState> {
  const list = state.entries[listId];
  if (!list) return state.entries;
  return {
    ...state.entries,
    [listId]: { ...list, entries: update(list.entries) },
  };
}

export function savedListsReducer(
  state: SavedListsState,
  action: SavedListsAction
): SavedListsState {
  switch (action.type) {
    case "load":
      return { ...state, status: "loading", message: null };
    case "loaded":
      return { ...state, status: "ready", lists: action.lists, message: null };
    case "load-failed":
      return { ...state, status: "error", message: action.message };
    case "created":
      return {
        ...state,
        status: "ready",
        lists: [
          ...state.lists.filter((list) => list.id !== action.list.id),
          action.list,
        ],

        entries: {
          ...state.entries,
          [action.list.id]: { status: "ready", entries: [] },
        },
      };
    case "renamed":
      return {
        ...state,
        lists: state.lists.map((list) =>
          list.id === action.list.id ? action.list : list
        ),
      };
    case "deleted": {
      const entries = Object.fromEntries(
        Object.entries(state.entries).filter(([listId]) => listId !== action.id)
      );
      return {
        ...state,
        lists: state.lists.filter((list) => list.id !== action.id),
        entries,
        pending: state.pending.filter(
          (key) => !key.startsWith(`${action.id}:`)
        ),
      };
    }
    case "entries-load":
      return {
        ...state,
        entries: {
          ...state.entries,
          [action.listId]: {
            status: "loading",
            entries: state.entries[action.listId]?.entries ?? [],
          },
        },
      };
    case "entries-loaded":
      return {
        ...state,
        entries: {
          ...state.entries,
          [action.listId]: { status: "ready", entries: action.entries },
        },
      };
    case "entries-failed":
      return {
        ...state,
        entries: {
          ...state.entries,
          [action.listId]: {
            status: "error",
            entries: state.entries[action.listId]?.entries ?? [],
          },
        },
      };
    case "entry-started": {
      const key = entryKey(action.listId, action.placeId);
      return state.pending.includes(key)
        ? state
        : { ...state, pending: [...state.pending, key] };
    }
    case "entry-added": {
      const { entry } = action;

      return {
        ...state,
        entries: updateEntries(state, entry.listId, (entries) => [
          entry,
          ...entries.filter((item) => item.placeId !== entry.placeId),
        ]),
        pending: withoutPending(state, entry.listId, entry.placeId),
      };
    }
    case "entry-removed":
      return {
        ...state,
        entries: updateEntries(state, action.listId, (entries) =>
          removePlaceFromList(entries, action.listId, action.placeId)
        ),
        pending: withoutPending(state, action.listId, action.placeId),
      };
    case "entry-failed":
      return {
        ...state,
        pending: withoutPending(state, action.listId, action.placeId),
      };
    case "places-unbookmarked": {
      if (action.placeIds.length === 0) return state;
      const gone = new Set(action.placeIds);
      return {
        ...state,
        entries: Object.fromEntries(
          Object.entries(state.entries).map(([listId, list]) => [
            listId,
            {
              ...list,
              entries: list.entries.filter((entry) => !gone.has(entry.placeId)),
            },
          ])
        ),
      };
    }
  }
}

/**
 * The custom lists of the Saved page (US-D2-01, #47): named groups of bookmarks.
 *
 * Pure state of the Lists section of the screen (#49), so the rules can be tested without React.
 */

/** A list as the Lists API answers it: `GET /api/lists`, `POST /api/lists`, `PATCH /api/lists/[id]`. */
export interface SavedList {
  id: string;
  name: string;
  createdAt: string;
}

export type SavedListsState =
  | { status: "loading"; lists: SavedList[] }
  | { status: "ready"; lists: SavedList[] }
  | { status: "error"; lists: SavedList[]; message: string };

export type SavedListsAction =
  | { type: "load" }
  | { type: "loaded"; lists: SavedList[] }
  | { type: "load-failed"; message: string }
  | { type: "created"; list: SavedList }
  | { type: "renamed"; list: SavedList }
  | { type: "deleted"; id: string };

export const initialSavedListsState: SavedListsState = {
  status: "loading",
  lists: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** One list from a body of the API, or null when it is not one. */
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

/** The lists of a `GET /api/lists` body, skipping the items that are not lists; null when it is not an array. */
export function parseSavedLists(body: unknown): SavedList[] | null {
  if (!Array.isArray(body)) {
    return null;
  }

  return body
    .map(parseSavedList)
    .filter((list): list is SavedList => list !== null);
}

export function savedListsReducer(
  state: SavedListsState,
  action: SavedListsAction
): SavedListsState {
  switch (action.type) {
    case "load":
      return { status: "loading", lists: state.lists };
    case "loaded":
      return { status: "ready", lists: action.lists };
    case "load-failed":
      return { status: "error", lists: state.lists, message: action.message };
    case "created":
      // The API orders the lists by creation, so a new one goes last; a repeated answer is not added twice.
      return {
        status: "ready",
        lists: [
          ...state.lists.filter((list) => list.id !== action.list.id),
          action.list,
        ],
      };
    case "renamed":
      // Keeps its place in the order: renaming does not change when it was created.
      return {
        ...state,
        lists: state.lists.map((list) =>
          list.id === action.list.id ? action.list : list
        ),
      };
    case "deleted":
      return {
        ...state,
        lists: state.lists.filter((list) => list.id !== action.id),
      };
  }
}

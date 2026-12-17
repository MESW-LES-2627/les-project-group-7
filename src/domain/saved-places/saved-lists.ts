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
      return {
        status: "ready",
        lists: [
          ...state.lists.filter((list) => list.id !== action.list.id),
          action.list,
        ],
      };
    case "renamed":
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

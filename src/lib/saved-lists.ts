import {
  parseListEntries,
  parseListEntry,
  parseSavedList,
  parseSavedLists,
  type ListEntry,
  type SavedList,
} from "@/domain/saved-places/saved-lists";
import { createListsMock } from "./saved-lists.mock";

export const LISTS_API = "/api/lists";

export type ListsResult =
  { ok: true; lists: SavedList[] } | { ok: false; message: string };

export type ListResult =
  { ok: true; list: SavedList } | { ok: false; message: string };

export type ListDeleteResult = { ok: true } | { ok: false; message: string };

export type ListEntriesResult =
  { ok: true; entries: ListEntry[] } | { ok: false; message: string };

export type ListEntryRefusal = "NOT_BOOKMARKED" | "ALREADY_IN_LIST";

export type ListEntryResult =
  | { ok: true; entry: ListEntry }
  | { ok: false; message: string; reason?: ListEntryRefusal };

const SESSION_EXPIRED = "Your session expired. Log in again.";
const LIST_GONE = "This list does not exist any more.";

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

let mock: Fetcher | null = null;

export function listsApiMocked(): boolean {
  return process.env.NEXT_PUBLIC_LISTS_API_MOCK !== "false";
}

function listsFetch(path: string, init?: RequestInit): Promise<Response> {
  if (listsApiMocked()) {
    mock ??= createListsMock();
    return mock(path, init);
  }
  return fetch(path, init);
}

async function errorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string" &&
    body.error
  ) {
    return body.error;
  }
  return fallback;
}

export async function fetchLists(): Promise<ListsResult> {
  const failed = {
    ok: false,
    message: "Could not load your lists. Please try again.",
  } as const;

  try {
    const response = await listsFetch(LISTS_API, { cache: "no-store" });

    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
    if (!response.ok) return failed;

    const lists = parseSavedLists(await response.json().catch(() => null));
    return lists ? { ok: true, lists } : failed;
  } catch {
    return failed;
  }
}

async function listAnswer(
  response: Response,
  fallback: string
): Promise<ListResult> {
  if (response.ok) {
    const list = parseSavedList(await response.json().catch(() => null));
    return list ? { ok: true, list } : { ok: false, message: fallback };
  }
  if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
  if (response.status === 404) return { ok: false, message: LIST_GONE };
  if (response.status === 400 || response.status === 409) {
    return { ok: false, message: await errorMessage(response, fallback) };
  }
  return { ok: false, message: fallback };
}

export async function createList(name: string): Promise<ListResult> {
  const fallback = "Could not create the list. Please try again.";

  try {
    const response = await listsFetch(LISTS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    return await listAnswer(response, fallback);
  } catch {
    return { ok: false, message: fallback };
  }
}

export async function renameList(
  id: string,
  name: string
): Promise<ListResult> {
  const fallback = "Could not rename the list. Please try again.";

  try {
    const response = await listsFetch(
      `${LISTS_API}/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }
    );
    return await listAnswer(response, fallback);
  } catch {
    return { ok: false, message: fallback };
  }
}

export async function deleteList(id: string): Promise<ListDeleteResult> {
  const failed = {
    ok: false,
    message: "Could not delete the list. Please try again.",
  } as const;

  try {
    const response = await listsFetch(
      `${LISTS_API}/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );

    if ([200, 204, 404].includes(response.status)) return { ok: true };
    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
    return failed;
  } catch {
    return failed;
  }
}

function entriesPath(listId: string, placeId?: string): string {
  const path = `${LISTS_API}/${encodeURIComponent(listId)}/entries`;
  return placeId === undefined
    ? path
    : `${path}/${encodeURIComponent(placeId)}`;
}

export async function fetchListEntries(
  listId: string
): Promise<ListEntriesResult> {
  const failed = {
    ok: false,
    message: "Could not load the places of this list. Please try again.",
  } as const;

  try {
    const response = await listsFetch(entriesPath(listId), {
      cache: "no-store",
    });

    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
    if (response.status === 404) return { ok: false, message: LIST_GONE };
    if (!response.ok) return failed;

    const entries = parseListEntries(await response.json().catch(() => null));
    return entries ? { ok: true, entries } : failed;
  } catch {
    return failed;
  }
}

export async function addListEntry(
  listId: string,
  placeId: string
): Promise<ListEntryResult> {
  const fallback = "Could not add the place to the list. Please try again.";

  try {
    const response = await listsFetch(entriesPath(listId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeId }),
    });

    const body: unknown = await response.json().catch(() => null);
    const answer = typeof body === "object" && body !== null ? body : {};

    if (response.ok) {
      const entry = parseListEntry(body);
      return entry ? { ok: true, entry } : { ok: false, message: fallback };
    }
    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };

    const reason =
      "reason" in answer &&
      (answer.reason === "NOT_BOOKMARKED" ||
        answer.reason === "ALREADY_IN_LIST")
        ? answer.reason
        : undefined;
    if (reason === "NOT_BOOKMARKED") {
      return {
        ok: false,
        reason,
        message: "Bookmark this place before adding it to a list.",
      };
    }
    if (reason === "ALREADY_IN_LIST") {
      return {
        ok: false,
        reason,
        message: "The place is already in this list.",
      };
    }
    if (response.status === 404) {
      const error = "error" in answer ? answer.error : null;
      return {
        ok: false,
        message:
          error === "Place not found"
            ? "This place does not exist any more."
            : LIST_GONE,
      };
    }
    return { ok: false, message: fallback };
  } catch {
    return { ok: false, message: fallback };
  }
}

export async function removeListEntry(
  listId: string,
  placeId: string
): Promise<ListDeleteResult> {
  const failed = {
    ok: false,
    message: "Could not remove the place from the list. Please try again.",
  } as const;

  try {
    const response = await listsFetch(entriesPath(listId, placeId), {
      method: "DELETE",
    });

    if ([200, 204, 404].includes(response.status)) return { ok: true };
    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
    return failed;
  } catch {
    return failed;
  }
}

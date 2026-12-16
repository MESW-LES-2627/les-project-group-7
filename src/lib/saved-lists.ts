import {
  parseSavedList,
  parseSavedLists,
  type SavedList,
} from "@/domain/saved-places/saved-lists";
import { createListsMock } from "./saved-lists.mock";

/**
 * Calls of the Lists API (#48), for the Lists section of the Saved page (#49).
 *
 * - `GET    /api/lists`      → 200 with the lists of the user
 * - `POST   /api/lists`      → 201 (400 for a bad name, 409 for a name the user already has)
 * - `PATCH  /api/lists/[id]` → 200 (400, 404 when the list does not exist or is not theirs, 409)
 * - `DELETE /api/lists/[id]` → 204 (404)
 *
 * All of them answer 401 when nobody is logged in.
 *
 * Until the API is merged the calls go to an in-browser mock with the same answers
 * (`saved-lists.mock.ts`). Set `NEXT_PUBLIC_LISTS_API_MOCK=false` to call the real routes.
 */
export const LISTS_API = "/api/lists";

export type ListsResult =
  { ok: true; lists: SavedList[] } | { ok: false; message: string };

export type ListResult =
  { ok: true; list: SavedList } | { ok: false; message: string };

export type ListDeleteResult = { ok: true } | { ok: false; message: string };

const SESSION_EXPIRED = "Your session expired. Log in again.";
const LIST_GONE = "This list does not exist any more.";

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

let mock: Fetcher | null = null;

/** True while the screen works against the mock and not the real API. */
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

/** The `error` message of an answer, or the fallback when it has none. */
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

/** Reads the answer of a create or a rename: the list, or the message to show next to the name. */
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

    // 404: it was already gone, which is what was asked.
    if ([200, 204, 404].includes(response.status)) return { ok: true };
    if (response.status === 401) return { ok: false, message: SESSION_EXPIRED };
    return failed;
  } catch {
    return failed;
  }
}

import { validateSavedListInput } from "@/domain/saved-places/saved-list-validation";
import { validateListEntryInput } from "@/domain/saved-places/list-entry-validation";
import { decideAddListEntry } from "@/domain/saved-places/list-entries";
import type { SavedList } from "@/domain/saved-places/saved-lists";
import type { SavedPlaceSummary } from "@/domain/saved-places/saved-places";
import { fetchSavedPlaces } from "./saved-places";

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

interface Store<T> {
  read: () => T[];
  write: (items: T[]) => void;
}

interface StoredEntry {
  id: string;
  listId: string;
  placeId: string;
  addedAt: string;
}

const LISTS_KEY = "detourist:mock-lists";
const ENTRIES_KEY = "detourist:mock-list-entries";
const DUPLICATE_LIST_NAME_ERROR = "You already have a list with this name";

function browserStore<T>(key: string): Store<T> {
  let memory: T[] = [];

  const storage = (): Storage | null => {
    try {
      return typeof window === "undefined" ? null : window.sessionStorage;
    } catch {
      return null;
    }
  };

  return {
    read() {
      const saved = storage()?.getItem(key);
      if (saved) {
        try {
          memory = JSON.parse(saved) as T[];
        } catch {}
      }
      return memory;
    },
    write(items) {
      memory = items;
      storage()?.setItem(key, JSON.stringify(items));
    },
  };
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function wait(ms: number): Promise<void> {
  return ms > 0
    ? new Promise((resolve) => setTimeout(resolve, ms))
    : Promise.resolve();
}

function readBody(init?: RequestInit): unknown {
  try {
    return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  } catch {
    return undefined;
  }
}

function badName(body: unknown): Response | { name: string } {
  const validation = validateSavedListInput(body);
  if (validation.ok) return validation.value;

  const error = Object.values(validation.errors)[0] ?? "Invalid list input";
  return json({ error, errors: validation.errors }, 400);
}

async function realBookmarks(): Promise<SavedPlaceSummary[] | null> {
  const result = await fetchSavedPlaces();
  return result.ok
    ? result.saved
        .filter((saved) => saved.type === "BOOKMARK")
        .map((saved) => saved.place)
    : null;
}

export function createListsMock({
  store = browserStore<SavedList>(LISTS_KEY),
  entryStore = browserStore<StoredEntry>(ENTRIES_KEY),
  bookmarks = realBookmarks,
  delayMs = 250,
  newId = () =>
    `mock-list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  now = () => new Date(),
}: {
  store?: Store<SavedList>;
  entryStore?: Store<StoredEntry>;
  bookmarks?: () => Promise<SavedPlaceSummary[] | null>;
  delayMs?: number;
  newId?: () => string;
  now?: () => Date;
} = {}): Fetcher {
  return async (path, init) => {
    await wait(delayMs);

    const method = (init?.method ?? "GET").toUpperCase();
    const id = path.match(/^\/api\/lists\/([^/?]+)$/)?.[1];
    const lists = store.read();

    const entriesMatch = path.match(
      /^\/api\/lists\/([^/?]+)\/entries(?:\/([^/?]+))?$/
    );
    if (entriesMatch) {
      return entries(
        decodeURIComponent(entriesMatch[1]),
        entriesMatch[2] === undefined
          ? undefined
          : decodeURIComponent(entriesMatch[2]),
        method,
        init
      );
    }

    if (path === "/api/lists" && method === "GET") {
      return json(lists, 200);
    }

    if (path === "/api/lists" && method === "POST") {
      const input = badName(readBody(init));
      if (input instanceof Response) return input;

      if (lists.some((list) => list.name === input.name)) {
        return json({ error: DUPLICATE_LIST_NAME_ERROR }, 409);
      }

      const created: SavedList = {
        id: newId(),
        name: input.name,
        createdAt: now().toISOString(),
      };
      store.write([...lists, created]);
      return json(created, 201);
    }

    if (id !== undefined && method === "PATCH") {
      const input = badName(readBody(init));
      if (input instanceof Response) return input;

      const existing = lists.find((list) => list.id === id);
      if (!existing) return json({ error: "List not found" }, 404);
      if (existing.name === input.name) return json(existing, 200);

      if (lists.some((list) => list.id !== id && list.name === input.name)) {
        return json({ error: DUPLICATE_LIST_NAME_ERROR }, 409);
      }

      const renamed = { ...existing, name: input.name };
      store.write(lists.map((list) => (list.id === id ? renamed : list)));
      return json(renamed, 200);
    }

    if (id !== undefined && method === "DELETE") {
      if (!lists.some((list) => list.id === id)) {
        return json({ error: "List not found" }, 404);
      }

      store.write(lists.filter((list) => list.id !== id));

      entryStore.write(
        entryStore.read().filter((entry) => entry.listId !== id)
      );
      return new Response(null, { status: 204 });
    }

    return json({ error: "Not found" }, 404);
  };

  async function entries(
    listId: string,
    placeId: string | undefined,
    method: string,
    init?: RequestInit
  ): Promise<Response> {
    if (!store.read().some((list) => list.id === listId)) {
      return json({ error: "List not found" }, 404);
    }

    const bookmarked = await bookmarks();
    if (!bookmarked) {
      return json({ error: "Failed to read the bookmarks" }, 500);
    }
    const places = new Map(bookmarked.map((place) => [place.id, place]));

    const stored = entryStore.read();
    const kept = stored.filter((entry) => places.has(entry.placeId));
    if (kept.length !== stored.length) entryStore.write(kept);

    if (method === "GET" && placeId === undefined) {
      const answer = kept
        .filter((entry) => entry.listId === listId)
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
        .map((entry) => ({ ...entry, place: places.get(entry.placeId) }));
      return json(answer, 200);
    }

    if (method === "POST" && placeId === undefined) {
      const validation = validateListEntryInput(readBody(init));
      if (!validation.ok) {
        const error =
          Object.values(validation.errors)[0] ?? "Invalid list entry input";
        return json({ error, errors: validation.errors }, 400);
      }

      const target = validation.value.placeId;
      const decision = decideAddListEntry({
        placeId: target,
        isBookmarked: places.has(target),
        existingPlaceIds: kept
          .filter((entry) => entry.listId === listId)
          .map((entry) => entry.placeId),
      });
      if (!decision.ok) {
        return json(
          { error: decision.error, reason: decision.reason },
          decision.reason === "NOT_BOOKMARKED" ? 400 : 409
        );
      }

      const created: StoredEntry = {
        id: newId(),
        listId,
        placeId: target,
        addedAt: now().toISOString(),
      };
      entryStore.write([...kept, created]);
      return json({ ...created, place: places.get(target) }, 201);
    }

    if (method === "DELETE" && placeId !== undefined) {
      const remaining = kept.filter(
        (entry) => !(entry.listId === listId && entry.placeId === placeId)
      );
      if (remaining.length === kept.length) {
        return json({ error: "List entry not found" }, 404);
      }
      entryStore.write(remaining);
      return new Response(null, { status: 204 });
    }

    return json({ error: "Not found" }, 404);
  }
}

export function memoryStore<T>(initial: T[] = []): Store<T> {
  let items = initial;
  return {
    read: () => items,
    write: (next) => {
      items = next;
    },
  };
}

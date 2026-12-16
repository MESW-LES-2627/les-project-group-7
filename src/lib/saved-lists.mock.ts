import { validateSavedListInput } from "@/domain/saved-places/saved-list-validation";
import type { SavedList } from "@/domain/saved-places/saved-lists";

/**
 * A stand-in for the Lists API (#48) while it is not merged, used by the Lists screen (#49).
 *
 * It answers the same requests with the same status codes and bodies as the real routes in
 * `src/app/api/lists`, so `src/lib/saved-lists.ts` reads both the same way:
 *
 * - `GET    /api/lists`      → 200 with the lists, oldest first
 * - `POST   /api/lists`      → 201 with the list; 400 `{ error, errors }` for a bad name; 409 for a name already used
 * - `PATCH  /api/lists/[id]` → 200 with the list; 400; 404 when there is no such list; 409
 * - `DELETE /api/lists/[id]` → 204; 404
 *
 * The lists are kept in the browser tab (sessionStorage), so they survive a reload of the page but are
 * never shared with anyone. Turn it off with `NEXT_PUBLIC_LISTS_API_MOCK=false` once the API is live.
 */

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

interface Store {
  read: () => SavedList[];
  write: (lists: SavedList[]) => void;
}

const STORAGE_KEY = "detourist:mock-lists";
const DUPLICATE_LIST_NAME_ERROR = "You already have a list with this name";

/** A store in memory, with the lists of sessionStorage when the page has it. */
function browserStore(): Store {
  let memory: SavedList[] = [];

  const storage = (): Storage | null => {
    try {
      return typeof window === "undefined" ? null : window.sessionStorage;
    } catch {
      return null;
    }
  };

  return {
    read() {
      const saved = storage()?.getItem(STORAGE_KEY);
      if (saved) {
        try {
          memory = JSON.parse(saved) as SavedList[];
        } catch {
          // A broken copy is ignored: the mock starts again from what it has in memory.
        }
      }
      return memory;
    },
    write(lists) {
      memory = lists;
      storage()?.setItem(STORAGE_KEY, JSON.stringify(lists));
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

/** The 400 answer of the API: the first message as `error`, all of them as `errors`. */
function badName(body: unknown): Response | { name: string } {
  const validation = validateSavedListInput(body);
  if (validation.ok) return validation.value;

  const error = Object.values(validation.errors)[0] ?? "Invalid list input";
  return json({ error, errors: validation.errors }, 400);
}

export function createListsMock({
  store = browserStore(),
  delayMs = 250,
  newId = () =>
    `mock-list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  now = () => new Date(),
}: {
  store?: Store;
  delayMs?: number;
  newId?: () => string;
  now?: () => Date;
} = {}): Fetcher {
  return async (path, init) => {
    await wait(delayMs);

    const method = (init?.method ?? "GET").toUpperCase();
    const id = path.match(/^\/api\/lists\/([^/?]+)$/)?.[1];
    const lists = store.read();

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
      return new Response(null, { status: 204 });
    }

    return json({ error: "Not found" }, 404);
  };
}

/** A store in memory only, for the tests. */
export function memoryStore(initial: SavedList[] = []): Store {
  let lists = initial;
  return {
    read: () => lists,
    write: (next) => {
      lists = next;
    },
  };
}

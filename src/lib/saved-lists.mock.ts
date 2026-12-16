import { validateSavedListInput } from "@/domain/saved-places/saved-list-validation";
import type { SavedList } from "@/domain/saved-places/saved-lists";

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

interface Store {
  read: () => SavedList[];
  write: (lists: SavedList[]) => void;
}

const STORAGE_KEY = "detourist:mock-lists";
const DUPLICATE_LIST_NAME_ERROR = "You already have a list with this name";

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
        } catch {}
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

export function memoryStore(initial: SavedList[] = []): Store {
  let lists = initial;
  return {
    read: () => lists,
    write: (next) => {
      lists = next;
    },
  };
}

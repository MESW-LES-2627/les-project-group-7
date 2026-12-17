import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { DELETE, GET, POST } from "./route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findList: vi.fn(),
  findPlace: vi.fn(),
  findSavedPlace: vi.fn(),
  findListEntry: vi.fn(),
  findListEntries: vi.fn(),
  createListEntry: vi.fn(),
  deleteListEntries: vi.fn(),
  deleteSavedPlaces: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/guard", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    savedList: {
      findFirst: mocks.findList,
    },
    place: {
      findUnique: mocks.findPlace,
    },
    savedPlace: {
      findUnique: mocks.findSavedPlace,
      deleteMany: mocks.deleteSavedPlaces,
    },
    listEntry: {
      findUnique: mocks.findListEntry,
      findMany: mocks.findListEntries,
      create: mocks.createListEntry,
      deleteMany: mocks.deleteListEntries,
    },
    $transaction: mocks.transaction,
  },
}));

const context = (id = "list-1") => ({ params: Promise.resolve({ id }) });

function makeRequest(
  method: "GET" | "POST" | "DELETE",
  body?: unknown,
  listId = "list-1"
): Request {
  return new Request(`http://localhost:3000/api/lists/${listId}/entries`, {
    method,
    headers:
      method === "GET"
        ? undefined
        : {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const sampleEntry = {
  id: "entry-1",
  listId: "list-1",
  placeId: "place-1",
  addedAt: new Date("2026-12-10T10:00:00Z"),
  place: {
    id: "place-1",
    name: "Livraria Lello",
    category: "OTHER",
    address: "Porto, Portugal",
    latitude: 41.146,
    longitude: -8.614,
    priceLevel: "€",
    averageRating: 4.5,
    reviewCount: 12,
    city: { id: "city-porto", name: "Porto", country: "Portugal" },
  },
};

// @covers US-D2-02 AC1 AC2 AC4
describe("GET /api/lists/[id]/entries", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList.mockResolvedValue({ id: "list-1" });
    mocks.findListEntries.mockResolvedValue([sampleEntry]);
  });

  it("returns the entries of the authenticated user's list (AC1)", async () => {
    const response = await GET(makeRequest("GET"), context("list-1"));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toHaveLength(1);
    expect(data[0].place.name).toBe("Livraria Lello");
    expect(mocks.findList).toHaveBeenCalledWith({
      where: { id: "list-1", userId: "user-1" },
      select: { id: true },
    });
    expect(mocks.findListEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { listId: "list-1" },
        orderBy: [{ addedAt: "desc" }, { id: "asc" }],
      })
    );
  });

  it("returns an empty array when the list has no entries", async () => {
    mocks.findListEntries.mockResolvedValue([]);

    const response = await GET(makeRequest("GET"), context("list-1"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.findList.mockResolvedValue(null);

    const response = await GET(
      makeRequest("GET", undefined, "other-list"),
      context("other-list")
    );

    expect(response.status).toBe(404);
    expect(mocks.findListEntries).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated users", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await GET(makeRequest("GET"), context("list-1"));

    expect(response.status).toBe(401);
    expect(mocks.findList).not.toHaveBeenCalled();
  });

  it("returns 500 when the database fails", async () => {
    mocks.findListEntries.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await GET(makeRequest("GET"), context("list-1"));

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("POST /api/lists/[id]/entries", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList.mockResolvedValue({ id: "list-1" });
    mocks.findPlace.mockResolvedValue({ id: "place-1" });
    mocks.findSavedPlace.mockResolvedValue({ id: "bookmark-1" });
    mocks.findListEntry.mockResolvedValue(null);
    mocks.queryRaw.mockResolvedValue([]);
    mocks.createListEntry.mockImplementation(async ({ data }) => ({
      ...sampleEntry,
      listId: data.listId,
      placeId: data.placeId,
    }));
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        savedList: { findFirst: mocks.findList },
        place: { findUnique: mocks.findPlace },
        savedPlace: { findUnique: mocks.findSavedPlace },
        listEntry: {
          findUnique: mocks.findListEntry,
          create: mocks.createListEntry,
        },
        $queryRaw: mocks.queryRaw,
      })
    );
  });

  it("adds a bookmarked place to the user's list (AC1)", async () => {
    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(data).toMatchObject({
      id: "entry-1",
      listId: "list-1",
      placeId: "place-1",
      place: { id: "place-1", name: "Livraria Lello" },
    });
    expect(mocks.queryRaw).toHaveBeenCalledOnce();
    expect(mocks.createListEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { listId: "list-1", placeId: "place-1" },
      })
    );
  });

  it("allows adding the same bookmarked place to another list (AC1)", async () => {
    mocks.findList.mockResolvedValue({ id: "list-2" });

    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }, "list-2"),
      context("list-2")
    );

    expect(response.status).toBe(201);
    expect(mocks.createListEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { listId: "list-2", placeId: "place-1" },
      })
    );
  });

  it("refuses adding a place that is not bookmarked and tells the user to bookmark it (AC4)", async () => {
    mocks.findSavedPlace.mockResolvedValue(null);

    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.reason).toBe("NOT_BOOKMARKED");
    expect(data.error).toMatch(/bookmark/i);
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("returns 409 when the place is already in the list", async () => {
    mocks.findListEntry.mockResolvedValue({ placeId: "place-1" });

    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(409);
    const data = await response.json();
    expect(data.reason).toBe("ALREADY_IN_LIST");
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("returns 409 on a unique constraint race condition (P2002)", async () => {
    mocks.createListEntry.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "6.4.0",
      })
    );

    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(409);
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.findList.mockResolvedValue(null);

    const response = await POST(
      makeRequest("POST", { placeId: "place-1" }, "other-list"),
      context("other-list")
    );

    expect(response.status).toBe(404);
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("returns 404 when the place does not exist", async () => {
    mocks.findPlace.mockResolvedValue(null);

    const response = await POST(
      makeRequest("POST", { placeId: "missing-place" }),
      context("list-1")
    );

    expect(response.status).toBe(404);
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON, empty placeId, or client-supplied userId", async () => {
    const badJson = await POST(
      new Request("http://localhost:3000/api/lists/list-1/entries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: "{bad-json",
      }),
      context("list-1")
    );
    expect(badJson.status).toBe(400);

    const blankPlace = await POST(
      makeRequest("POST", { placeId: "   " }),
      context("list-1")
    );
    expect(blankPlace.status).toBe(400);

    const withUserId = await POST(
      makeRequest("POST", { placeId: "place-1", userId: "user-2" }),
      context("list-1")
    );
    expect(withUserId.status).toBe(400);
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and cross-origin requests", async () => {
    mocks.requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });
    const unauth = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );
    expect(unauth.status).toBe(401);

    mocks.requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });
    const crossOrigin = await POST(
      makeRequest("POST", { placeId: "place-1" }),
      context("list-1")
    );
    expect(crossOrigin.status).toBe(403);
    expect(mocks.createListEntry).not.toHaveBeenCalled();
  });

  it("returns 500 when the database fails", async () => {
    mocks.createListEntry.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await POST(
        makeRequest("POST", { placeId: "place-1" }),
        context("list-1")
      );

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("DELETE /api/lists/[id]/entries", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList.mockResolvedValue({ id: "list-1" });
    mocks.deleteListEntries.mockResolvedValue({ count: 1 });
  });

  it("removes the place from the specified list while leaving other lists and bookmarks intact (AC2)", async () => {
    const response = await DELETE(
      makeRequest("DELETE", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(204);
    expect(mocks.deleteListEntries).toHaveBeenCalledExactlyOnceWith({
      where: {
        listId: "list-1",
        placeId: "place-1",
      },
    });
    expect(mocks.deleteSavedPlaces).not.toHaveBeenCalled();
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.findList.mockResolvedValue(null);

    const response = await DELETE(
      makeRequest("DELETE", { placeId: "place-1" }, "other-list"),
      context("other-list")
    );

    expect(response.status).toBe(404);
    expect(mocks.deleteListEntries).not.toHaveBeenCalled();
  });

  it("returns 404 when the place is not in the list", async () => {
    mocks.deleteListEntries.mockResolvedValue({ count: 0 });

    const response = await DELETE(
      makeRequest("DELETE", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(404);
  });

  it("returns 400 for invalid input", async () => {
    const response = await DELETE(
      makeRequest("DELETE", { placeId: "" }),
      context("list-1")
    );

    expect(response.status).toBe(400);
    expect(mocks.deleteListEntries).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await DELETE(
      makeRequest("DELETE", { placeId: "place-1" }),
      context("list-1")
    );

    expect(response.status).toBe(401);
    expect(mocks.deleteListEntries).not.toHaveBeenCalled();
  });

  it("returns 500 when the database fails", async () => {
    mocks.deleteListEntries.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await DELETE(
        makeRequest("DELETE", { placeId: "place-1" }),
        context("list-1")
      );

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

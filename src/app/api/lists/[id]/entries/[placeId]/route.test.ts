import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "./route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findList: vi.fn(),
  deleteListEntries: vi.fn(),
  deleteSavedPlaces: vi.fn(),
}));

vi.mock("@/lib/guard", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    savedList: {
      findFirst: mocks.findList,
    },
    listEntry: {
      deleteMany: mocks.deleteListEntries,
    },
    savedPlace: {
      deleteMany: mocks.deleteSavedPlaces,
    },
  },
}));

const context = (id = "list-1", placeId = "place-1") => ({
  params: Promise.resolve({ id, placeId }),
});

function deleteRequest(listId = "list-1", placeId = "place-1"): Request {
  return new Request(
    `http://localhost:3000/api/lists/${listId}/entries/${placeId}`,
    {
      method: "DELETE",
      headers: {
        Origin: "http://localhost:3000",
      },
    }
  );
}

// @covers US-D2-02 AC2
describe("DELETE /api/lists/[id]/entries/[placeId]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList.mockResolvedValue({ id: "list-1" });
    mocks.deleteListEntries.mockResolvedValue({ count: 1 });
  });

  it("removes the entry from the specified list while keeping other lists and bookmarks intact (AC2)", async () => {
    const response = await DELETE(
      deleteRequest("list-1", "place-1"),
      context("list-1", "place-1")
    );

    expect(response.status).toBe(204);
    expect(mocks.findList).toHaveBeenCalledWith({
      where: { id: "list-1", userId: "user-1" },
      select: { id: true },
    });
    expect(mocks.deleteListEntries).toHaveBeenCalledExactlyOnceWith({
      where: {
        listId: "list-1",
        OR: [{ placeId: "place-1" }, { id: "place-1" }],
      },
    });
    expect(mocks.deleteSavedPlaces).not.toHaveBeenCalled();
  });

  it("returns 400 when the placeId parameter is blank", async () => {
    const response = await DELETE(
      deleteRequest("list-1", "   "),
      context("list-1", "   ")
    );

    expect(response.status).toBe(400);
    expect(mocks.findList).not.toHaveBeenCalled();
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.findList.mockResolvedValue(null);

    const response = await DELETE(
      deleteRequest("other-list", "place-1"),
      context("other-list", "place-1")
    );

    expect(response.status).toBe(404);
    expect(mocks.deleteListEntries).not.toHaveBeenCalled();
  });

  it("returns 404 when the entry does not exist in the list", async () => {
    mocks.deleteListEntries.mockResolvedValue({ count: 0 });

    const response = await DELETE(
      deleteRequest("list-1", "place-99"),
      context("list-1", "place-99")
    );

    expect(response.status).toBe(404);
  });

  it("rejects unauthenticated and cross-origin requests", async () => {
    mocks.requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });
    expect((await DELETE(deleteRequest(), context())).status).toBe(401);

    mocks.requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });
    expect((await DELETE(deleteRequest(), context())).status).toBe(403);
    expect(mocks.deleteListEntries).not.toHaveBeenCalled();
  });

  it("returns 500 when the database fails", async () => {
    mocks.deleteListEntries.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await DELETE(deleteRequest(), context());

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { DELETE, PATCH } from "./route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findList: vi.fn(),
  updateList: vi.fn(),
  deleteLists: vi.fn(),
  deleteSavedPlaces: vi.fn(),
}));

vi.mock("@/lib/guard", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    savedList: {
      findFirst: mocks.findList,
      update: mocks.updateList,
      deleteMany: mocks.deleteLists,
    },
    savedPlace: {
      deleteMany: mocks.deleteSavedPlaces,
    },
  },
}));

const context = (id = "list-1") => ({ params: Promise.resolve({ id }) });

function patchRequest(body: unknown, id = "list-1"): Request {
  return new Request(`http://localhost:3000/api/lists/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

function deleteRequest(id = "list-1"): Request {
  return new Request(`http://localhost:3000/api/lists/${id}`, {
    method: "DELETE",
    headers: {
      Origin: "http://localhost:3000",
    },
  });
}

// @covers US-D2-01 AC2 AC3 AC4
describe("PATCH /api/lists/[id]", () => {
  const existingList = {
    id: "list-1",
    name: "Old name",
    createdAt: new Date("2026-12-01T10:00:00Z"),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList
      .mockResolvedValueOnce(existingList)
      .mockResolvedValueOnce(null);
    mocks.updateList.mockImplementation(async ({ data }) => ({
      ...existingList,
      name: data.name,
    }));
  });

  it("renames a list owned by the authenticated user with trimmed name (AC2)", async () => {
    const response = await PATCH(
      patchRequest({ name: "  New name  " }),
      context("list-1")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "list-1",
      name: "New name",
    });
    expect(mocks.updateList).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "list-1", userId: "user-1" },
        data: { name: "New name" },
      })
    );
  });

  it("returns 200 when renaming a list to its current name", async () => {
    const response = await PATCH(
      patchRequest({ name: "  Old name  " }),
      context("list-1")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "list-1",
      name: "Old name",
    });
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated users", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await PATCH(
      patchRequest({ name: "New name" }),
      context("list-1")
    );

    expect(response.status).toBe(401);
    expect(mocks.findList).not.toHaveBeenCalled();
  });

  it("returns 400 with error and errors for empty, spaces-only, or too-long names (AC4)", async () => {
    for (const name of ["", "   ", "a".repeat(61)]) {
      const response = await PATCH(patchRequest({ name }), context("list-1"));

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toBeTruthy();
      expect(data.errors?.name).toBeTruthy();
    }
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON or client-supplied userId", async () => {
    const badJson = await PATCH(
      new Request("http://localhost:3000/api/lists/list-1", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: "{bad-json",
      }),
      context("list-1")
    );
    expect(badJson.status).toBe(400);

    const withUserId = await PATCH(
      patchRequest({ name: "New name", userId: "user-2" }),
      context("list-1")
    );
    expect(withUserId.status).toBe(400);
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.findList.mockReset();
    mocks.findList.mockResolvedValue(null);

    const response = await PATCH(
      patchRequest({ name: "New name" }, "other-list"),
      context("other-list")
    );

    expect(response.status).toBe(404);
    expect(mocks.findList).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "other-list", userId: "user-1" },
      })
    );
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("returns 409 when another list of the same user already has that name", async () => {
    mocks.findList.mockReset();
    mocks.findList
      .mockResolvedValueOnce(existingList)
      .mockResolvedValueOnce({ id: "list-2" });

    const response = await PATCH(
      patchRequest({ name: "Taken name" }),
      context("list-1")
    );

    expect(response.status).toBe(409);
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("returns 409 on a unique constraint race condition (P2002)", async () => {
    mocks.updateList.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "6.4.0",
      })
    );

    const response = await PATCH(
      patchRequest({ name: "New name" }),
      context("list-1")
    );

    expect(response.status).toBe(409);
  });

  it("returns 404 if the list is deleted before update (P2025)", async () => {
    mocks.updateList.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record not found", {
        code: "P2025",
        clientVersion: "6.4.0",
      })
    );

    const response = await PATCH(
      patchRequest({ name: "New name" }),
      context("list-1")
    );

    expect(response.status).toBe(404);
  });

  it("returns 500 on unexpected database errors", async () => {
    mocks.updateList.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await PATCH(
        patchRequest({ name: "New name" }),
        context("list-1")
      );

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("DELETE /api/lists/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.deleteLists.mockResolvedValue({ count: 1 });
  });

  it("deletes the user's list (204) without touching SavedPlace bookmarks (AC3)", async () => {
    const response = await DELETE(deleteRequest("list-1"), context("list-1"));

    expect(response.status).toBe(204);
    expect(mocks.deleteLists).toHaveBeenCalledWith({
      where: { id: "list-1", userId: "user-1" },
    });
    expect(mocks.deleteSavedPlaces).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated users", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await DELETE(deleteRequest("list-1"), context("list-1"));

    expect(response.status).toBe(401);
    expect(mocks.deleteLists).not.toHaveBeenCalled();
  });

  it("returns 404 when the list does not exist or belongs to another user", async () => {
    mocks.deleteLists.mockResolvedValue({ count: 0 });

    const response = await DELETE(
      deleteRequest("other-list"),
      context("other-list")
    );

    expect(response.status).toBe(404);
    expect(mocks.deleteLists).toHaveBeenCalledWith({
      where: { id: "other-list", userId: "user-1" },
    });
  });

  it("returns 500 on unexpected database errors", async () => {
    mocks.deleteLists.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await DELETE(deleteRequest("list-1"), context("list-1"));

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

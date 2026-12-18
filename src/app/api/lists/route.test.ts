import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findLists: vi.fn(),
  findList: vi.fn(),
  createList: vi.fn(),
}));

vi.mock("@/lib/guard", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    savedList: {
      findMany: mocks.findLists,
      findFirst: mocks.findList,
      create: mocks.createList,
    },
  },
}));

function postRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/lists", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

// @covers US-D2-01 AC1 AC4
describe("GET /api/lists", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findLists.mockResolvedValue([
      {
        id: "list-1",
        name: "Coffee spots",
        createdAt: new Date("2026-12-01T10:00:00Z"),
      },
    ]);
  });

  it("returns the authenticated user's lists (AC1)", async () => {
    const response = await GET(
      new Request("http://localhost:3000/api/lists?userId=another-user", {
        method: "GET",
      })
    );

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toHaveLength(1);
    expect(data[0].name).toBe("Coffee spots");

    expect(mocks.findLists).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
      })
    );
  });

  it("returns an empty array when the user has no lists", async () => {
    mocks.findLists.mockResolvedValue([]);

    const response = await GET(
      new Request("http://localhost:3000/api/lists", { method: "GET" })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("rejects unauthenticated users", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await GET(
      new Request("http://localhost:3000/api/lists", { method: "GET" })
    );

    expect(response.status).toBe(401);
    expect(mocks.findLists).not.toHaveBeenCalled();
  });

  it("returns 500 when the database fails", async () => {
    mocks.findLists.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await GET(
        new Request("http://localhost:3000/api/lists", { method: "GET" })
      );

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("POST /api/lists", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
    });
    mocks.findList.mockResolvedValue(null);
    mocks.createList.mockImplementation(async ({ data }) => ({
      id: "list-1",
      name: data.name,
      createdAt: new Date("2026-12-01T10:00:00Z"),
    }));
  });

  it("creates a trimmed list for the session user (AC1)", async () => {
    const response = await POST(postRequest({ name: "  Weekend cafes  " }));

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(data).toMatchObject({ id: "list-1", name: "Weekend cafes" });
    expect(mocks.createList).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userId: "user-1", name: "Weekend cafes" },
      })
    );
  });

  it("rejects unauthenticated users", async () => {
    mocks.requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await POST(postRequest({ name: "Weekend cafes" }));

    expect(response.status).toBe(401);
    expect(mocks.createList).not.toHaveBeenCalled();
  });

  it("returns 400 with error and errors for an empty or spaces-only name (AC4)", async () => {
    for (const name of ["", "   "]) {
      const response = await POST(postRequest({ name }));

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toBeTruthy();
      expect(data.errors?.name).toBeTruthy();
    }
    expect(mocks.createList).not.toHaveBeenCalled();
  });

  it("returns 400 with error and errors when the name exceeds 60 characters", async () => {
    const response = await POST(postRequest({ name: "a".repeat(61) }));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBeTruthy();
    expect(data.errors?.name).toBeTruthy();
    expect(mocks.createList).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON or client-supplied userId", async () => {
    const badJson = await POST(
      new Request("http://localhost:3000/api/lists", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: "{bad-json",
      })
    );
    expect(badJson.status).toBe(400);

    const withUserId = await POST(
      postRequest({ name: "Coffee", userId: "user-2" })
    );
    expect(withUserId.status).toBe(400);
    expect(mocks.createList).not.toHaveBeenCalled();
  });

  it("returns 409 when the user already has a list with the same name", async () => {
    mocks.findList.mockResolvedValue({ id: "list-1" });

    const response = await POST(postRequest({ name: "  Coffee spots  " }));

    expect(response.status).toBe(409);
    expect(mocks.findList).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", name: "Coffee spots" },
      })
    );
    expect(mocks.createList).not.toHaveBeenCalled();
  });

  it("returns 409 on a unique constraint race condition (P2002)", async () => {
    mocks.createList.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "6.4.0",
      })
    );

    const response = await POST(postRequest({ name: "Coffee spots" }));

    expect(response.status).toBe(409);
  });

  it("returns 500 on unexpected database errors", async () => {
    mocks.createList.mockRejectedValue(new Error("DB error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await POST(postRequest({ name: "Coffee spots" }));

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

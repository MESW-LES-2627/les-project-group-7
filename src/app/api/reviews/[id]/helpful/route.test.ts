import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, create, deleteMany, count, requireUser } = vi.hoisted(
  () => ({
    findUnique: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
    count: vi.fn(),
    requireUser: vi.fn(),
  })
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    review: { findUnique },
    helpfulVote: { create, deleteMany, count },
  },
}));

vi.mock("@/lib/guard", () => ({ requireUser }));

import { POST, DELETE } from "./route";

function callPost(id = "r1") {
  return POST(
    new Request(`http://localhost/api/reviews/${id}/helpful`, {
      method: "POST",
    }),
    { params: Promise.resolve({ id }) }
  );
}

function callDelete(id = "r1") {
  return DELETE(
    new Request(`http://localhost/api/reviews/${id}/helpful`, {
      method: "DELETE",
    }),
    { params: Promise.resolve({ id }) }
  );
}

beforeEach(() => {
  vi.resetAllMocks();

  requireUser.mockResolvedValue({
    ok: true,
    user: { id: "u1" },
  });

  findUnique.mockResolvedValue({
    id: "r1",
    userId: "u2",
  });

  create.mockResolvedValue({
    id: "v1",
    userId: "u1",
    reviewId: "r1",
  });

  deleteMany.mockResolvedValue({ count: 1 });
  count.mockResolvedValue(1);
});

describe("POST /api/reviews/[id]/helpful", () => {
  it("adds a helpful vote to another user's review", async () => {
    const response = await callPost();

    expect(response.status).toBe(200);

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        reviewId: "r1",
      },
    });

    expect(await response.json()).toEqual({
      helpfulCount: 1,
      hasVoted: true,
    });
  });

  it("returns 401 without authentication", async () => {
    requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await callPost();

    expect(response.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("returns 404 when the review does not exist", async () => {
    findUnique.mockResolvedValue(null);

    const response = await callPost();

    expect(response.status).toBe(404);
    expect(create).not.toHaveBeenCalled();
  });

  it("prevents voting on one's own review", async () => {
    findUnique.mockResolvedValue({
      id: "r1",
      userId: "u1",
    });

    const response = await callPost();

    expect(response.status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });

  it("uses the authenticated user instead of a client-supplied userId", async () => {
    const response = await POST(
      new Request("http://localhost/api/reviews/r1/helpful", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "u3" }),
      }),
      { params: Promise.resolve({ id: "r1" }) }
    );

    expect(response.status).toBe(200);
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        reviewId: "r1",
      },
    });
  });

  it("does not create a duplicate helpful vote", async () => {
    const { Prisma } = await import("@prisma/client");

    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.19.3",
      })
    );

    count.mockResolvedValue(1);

    const response = await callPost();

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      helpfulCount: 1,
      hasVoted: true,
    });
  });

  it("returns 500 if the database fails", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValue(new Error("Database failure"));

    try {
      const response = await callPost();

      expect(response.status).toBe(500);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("DELETE /api/reviews/[id]/helpful", () => {
  it("removes the logged-in user's helpful vote", async () => {
    count.mockResolvedValue(0);

    const response = await callDelete();

    expect(response.status).toBe(200);

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        userId: "u1",
        reviewId: "r1",
      },
    });

    expect(await response.json()).toEqual({
      helpfulCount: 0,
      hasVoted: false,
    });
  });

  it("returns 401 without authentication", async () => {
    requireUser.mockResolvedValue({
      ok: false,
      response: Response.json({ error: "Log in to do this" }, { status: 401 }),
    });

    const response = await callDelete();

    expect(response.status).toBe(401);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("returns 404 when the review does not exist", async () => {
    findUnique.mockResolvedValue(null);

    const response = await callDelete();

    expect(response.status).toBe(404);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("prevents removing votes from one's own review", async () => {
    findUnique.mockResolvedValue({
      id: "r1",
      userId: "u1",
    });

    const response = await callDelete();

    expect(response.status).toBe(403);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("allows removing an already absent vote", async () => {
    deleteMany.mockResolvedValue({ count: 0 });
    count.mockResolvedValue(0);

    const response = await callDelete();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      helpfulCount: 0,
      hasVoted: false,
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, getSession } = vi.hoisted(() => ({
  findMany: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    review: { findMany },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: { getSession },
  },
}));

import { GET } from "./route";

function callGet(query = "placeId=p1") {
  return GET(new Request(`http://localhost/api/reviews?${query}`));
}

const review = {
  id: "r1",
  placeId: "p1",
  userId: "u2",
  rating: 5,
  text: "Great place",
  createdAt: new Date("2026-12-15T10:00:00Z"),
  user: { id: "u2", username: "ana" },
  _count: { helpfulVotes: 3 },
  helpfulVotes: [],
};

describe("GET /api/reviews - helpful votes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getSession.mockResolvedValue(null);
    findMany.mockResolvedValue([review]);
  });

  it("returns helpful counts for visitors without login", async () => {
    const response = await callGet();

    expect(response.status).toBe(200);

    const data = await response.json();

    expect(data[0].helpfulCount).toBe(3);
    expect(data[0].hasVoted).toBe(false);
    expect(data[0]).not.toHaveProperty("_count");
    expect(data[0]).not.toHaveProperty("helpfulVotes");
  });

  it("returns hasVoted true when the logged-in user voted", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    findMany.mockResolvedValue([
      {
        ...review,
        helpfulVotes: [{ id: "v1" }],
      },
    ]);

    const response = await callGet();
    const data = await response.json();

    expect(data[0].helpfulCount).toBe(3);
    expect(data[0].hasVoted).toBe(true);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          helpfulVotes: {
            where: { userId: "u1" },
            select: { id: true },
          },
        }),
      })
    );
  });

  it("sorts reviews by newest first by default", async () => {
    await callGet();

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { placeId: "p1" },
        orderBy: { createdAt: "desc" },
      })
    );
  });

  it("sorts by helpful votes with newest as tie-breaker", async () => {
    const response = await callGet("placeId=p1&sort=most_helpful");

    expect(response.status).toBe(200);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ helpfulVotes: { _count: "desc" } }, { createdAt: "desc" }],
      })
    );
  });

  it("returns 400 without a placeId", async () => {
    const response = await callGet("sort=most_helpful");

    expect(response.status).toBe(400);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid sort option", async () => {
    const response = await callGet("placeId=p1&sort=invalid");

    expect(response.status).toBe(400);
    expect(findMany).not.toHaveBeenCalled();
  });
});

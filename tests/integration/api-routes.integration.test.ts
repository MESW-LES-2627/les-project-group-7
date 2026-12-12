import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getPlaces } from "@/app/api/places/route";

describe("API Integration Tests (Real Postgres)", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/health returns 200 with service status", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    // The service name follows the product name (renamed once already), so only its presence is checked.
    expect(typeof body.service).toBe("string");
  });

  it("GET /api/places returns places from database", async () => {
    const req = new Request("http://localhost:3000/api/places?city=Porto");
    const res = await getPlaces(req);
    expect(res.status).toBe(200);
    const places = await res.json();
    expect(Array.isArray(places)).toBe(true);
  });

  it("deleting a SavedList removes its entries and keeps the user's bookmark (AC3)", async () => {
    const place = await prisma.place.findFirst({ select: { id: true } });
    expect(place).not.toBeNull();
    if (!place) return;

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: {
        username: `list_test_${suffix}`,
        email: `list_test_${suffix}@example.test`,
        name: `list_test_${suffix}`,
      },
      select: { id: true },
    });

    try {
      const bookmark = await prisma.savedPlace.create({
        data: { userId: user.id, placeId: place.id, type: "BOOKMARK" },
      });
      const list = await prisma.savedList.create({
        data: { userId: user.id, name: "Weekend spots" },
      });
      await prisma.listEntry.create({
        data: { listId: list.id, placeId: place.id },
      });

      await expect(
        prisma.savedList.create({
          data: { userId: user.id, name: "Weekend spots" },
        })
      ).rejects.toThrow();

      await prisma.savedList.deleteMany({
        where: { id: list.id, userId: user.id },
      });

      const entriesLeft = await prisma.listEntry.count({
        where: { listId: list.id },
      });
      const bookmarkStillThere = await prisma.savedPlace.findUnique({
        where: { id: bookmark.id },
      });

      expect(entriesLeft).toBe(0);
      expect(bookmarkStillThere).not.toBeNull();
    } finally {
      await prisma.user.deleteMany({ where: { id: user.id } });
    }
  });
});

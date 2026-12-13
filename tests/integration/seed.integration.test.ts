import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { calculateAverageRating } from "@/domain/reviews/rating";

// @covers US-B2-01 AC1 AC2
describe("Seed (needs `npm run seed` first)", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates Porto, Paris and Berlin", async () => {
    const cities = await prisma.city.findMany({ select: { name: true } });
    expect(cities.map((c) => c.name)).toEqual(
      expect.arrayContaining(["Porto", "Paris", "Berlin"])
    );
  });

  it.each(["Porto", "Paris", "Berlin"])(
    "%s has rated places, and each rating is the average of its reviews",
    async (name) => {
      const places = await prisma.place.findMany({
        where: { city: { name }, reviewCount: { gt: 0 } },
        select: { averageRating: true, reviewCount: true, reviews: true },
      });
      expect(places.length).toBeGreaterThan(0);
      for (const place of places) {
        const ratings = place.reviews.map((r) => r.rating);
        expect(place.reviewCount).toBe(ratings.length);
        expect(place.averageRating).toBe(calculateAverageRating(ratings));
      }
    }
  );
});

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";

describe("Helpful votes - PostgreSQL integration", () => {
  it("creates votes, prevents duplicates, orders reviews and cascades deletions", async () => {
    // Safety: never write test records to the development or production DB.
    const databases = await prisma.$queryRaw<{ name: string }[]>`
      SELECT current_database() AS name
    `;

    const databaseName = databases[0]?.name;

    if (databaseName !== "les_test_db" && databaseName !== "tripbook_test") {
      throw new Error("Integration test requires a dedicated test database");
    }

    const suffix = randomUUID();
    const authorId = randomUUID();
    const voterId = randomUUID();
    const cityId = randomUUID();
    const placeId = randomUUID();
    const review1Id = randomUUID();
    const review2Id = randomUUID();

    try {
      await prisma.user.createMany({
        data: [
          {
            id: authorId,
            username: `author_${suffix}`,
            name: "Test Author",
            email: `author_${suffix}@example.test`,
          },
          {
            id: voterId,
            username: `voter_${suffix}`,
            name: "Test Voter",
            email: `voter_${suffix}@example.test`,
          },
        ],
      });

      await prisma.city.create({
        data: {
          id: cityId,
          name: "Helpful Test City",
          country: "Portugal",
          latitude: 41.15,
          longitude: -8.61,
        },
      });

      await prisma.place.create({
        data: {
          id: placeId,
          name: "Helpful Test Place",
          category: "RESTAURANT",
          address: "Test address",
          latitude: 41.15,
          longitude: -8.61,
          cityId,
        },
      });

      await prisma.review.createMany({
        data: [
          {
            id: review1Id,
            userId: authorId,
            placeId,
            rating: 5,
            text: "First test review",
          },
          {
            id: review2Id,
            userId: voterId,
            placeId,
            rating: 4,
            text: "Second test review",
          },
        ],
      });

      // The voter marks the author's review as helpful.
      await prisma.helpfulVote.create({
        data: {
          userId: voterId,
          reviewId: review1Id,
        },
      });

      expect(
        await prisma.helpfulVote.count({
          where: { reviewId: review1Id },
        })
      ).toBe(1);

      // The database must refuse a duplicate vote.
      await expect(
        prisma.helpfulVote.create({
          data: {
            userId: voterId,
            reviewId: review1Id,
          },
        })
      ).rejects.toMatchObject({ code: "P2002" });

      expect(
        await prisma.helpfulVote.count({
          where: { reviewId: review1Id },
        })
      ).toBe(1);

      // Reviews with more votes must appear first.
      const ordered = await prisma.review.findMany({
        where: { placeId },
        orderBy: [{ helpfulVotes: { _count: "desc" } }, { createdAt: "desc" }],
        select: {
          id: true,
          _count: { select: { helpfulVotes: true } },
        },
      });

      expect(ordered.map((review) => review.id)).toEqual([
        review1Id,
        review2Id,
      ]);
      expect(ordered[0]._count.helpfulVotes).toBe(1);

      // Removing the vote updates the count.
      await prisma.helpfulVote.deleteMany({
        where: {
          userId: voterId,
          reviewId: review1Id,
        },
      });

      expect(
        await prisma.helpfulVote.count({
          where: { reviewId: review1Id },
        })
      ).toBe(0);

      // Deleting a review must automatically delete its votes.
      await prisma.helpfulVote.create({
        data: {
          userId: voterId,
          reviewId: review1Id,
        },
      });

      await prisma.review.delete({
        where: { id: review1Id },
      });

      expect(
        await prisma.helpfulVote.count({
          where: { reviewId: review1Id },
        })
      ).toBe(0);
    } finally {
      // Remove temporary test records, including after a failed assertion.
      await prisma.helpfulVote.deleteMany({
        where: { reviewId: { in: [review1Id, review2Id] } },
      });

      await prisma.review.deleteMany({
        where: { id: { in: [review1Id, review2Id] } },
      });

      await prisma.place.deleteMany({
        where: { id: placeId },
      });

      await prisma.city.deleteMany({
        where: { id: cityId },
      });

      await prisma.user.deleteMany({
        where: { id: { in: [authorId, voterId] } },
      });
    }
  });
});

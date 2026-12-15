import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";

/**
 * POST /api/reviews/[id]/helpful
 *
 * Adds a helpful vote to another user's review.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  const { id: reviewId } = await params;
  const userId = guard.user.id;

  try {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });

    if (!review) {
      return NextResponse.json(
        { error: "Review not found" },
        { status: 404 }
      );
    }

    if (review.userId === userId) {
      return NextResponse.json(
        { error: "You cannot vote on your own review" },
        { status: 403 }
      );
    }

    try {
      await prisma.helpfulVote.create({
        data: { userId, reviewId },
      });
    } catch (error) {
      // The database uniqueness constraint prevents duplicate votes.
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002"
      ) {
        throw error;
      }
    }

    const helpfulCount = await prisma.helpfulVote.count({
      where: { reviewId },
    });

    return NextResponse.json({
      helpfulCount,
      hasVoted: true,
    });
  } catch (error) {
    console.error("POST /api/reviews/[id]/helpful failed:", error);

    return NextResponse.json(
      { error: "Could not add helpful vote" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/reviews/[id]/helpful
 *
 * Removes the logged-in user's helpful vote from a review.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  const { id: reviewId } = await params;
  const userId = guard.user.id;

  try {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });

    if (!review) {
      return NextResponse.json(
        { error: "Review not found" },
        { status: 404 }
      );
    }

    if (review.userId === userId) {
      return NextResponse.json(
        { error: "You cannot vote on your own review" },
        { status: 403 }
      );
    }

    await prisma.helpfulVote.deleteMany({
      where: { userId, reviewId },
    });

    const helpfulCount = await prisma.helpfulVote.count({
      where: { reviewId },
    });

    return NextResponse.json({
      helpfulCount,
      hasVoted: false,
    });
  } catch (error) {
    console.error("DELETE /api/reviews/[id]/helpful failed:", error);

    return NextResponse.json(
      { error: "Could not remove helpful vote" },
      { status: 500 }
    );
  }
}
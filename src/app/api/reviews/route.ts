import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { validateReviewInput } from "@/domain/reviews/review-validation";
import {
  ALREADY_REVIEWED_MESSAGE,
  isRepeatedReviewError,
} from "@/domain/reviews/one-review-rule";
import { cityByArea } from "@/domain/osm/city-rules";
import {
  parseDiscoveredPlace,
  type DiscoveredPlace,
} from "@/domain/osm/discovered-place";
import { refreshPlaceStats, markPlaceVisited } from "@/lib/place-stats";
import { findCatalogPlace, saveDiscoveredPlace } from "@/lib/discovered-places";
import { auth } from "@/lib/auth";

/**
 * GET /api/reviews?placeId={id}&sort=most_helpful
 *
 * Retrieves reviews with helpful vote counts and the current user's vote status.
 * By default, reviews are sorted by newest first.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const placeId = searchParams.get("placeId");
    const sort = searchParams.get("sort");

    if (!placeId) {
      return NextResponse.json(
        { error: "placeId query parameter is required" },
        { status: 400 }
      );
    }

    if (sort !== null && sort !== "newest" && sort !== "most_helpful") {
      return NextResponse.json(
        { error: "Invalid sort parameter" },
        { status: 400 }
      );
    }

    // Reading reviews is public. Authentication is optional.
    const session = await auth.api.getSession({
      headers: request.headers,
    });
    const userId = session?.user.id;

    const reviews = await prisma.review.findMany({
      where: { placeId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
        _count: {
          select: {
            helpfulVotes: true,
          },
        },
        helpfulVotes: {
          where: {
            userId: userId ?? "__anonymous__",
          },
          select: {
            id: true,
          },
        },
      },
      orderBy:
        sort === "most_helpful"
          ? [
              { helpfulVotes: { _count: "desc" } },
              { createdAt: "desc" },
            ]
          : { createdAt: "desc" },
    });

    return NextResponse.json(
      reviews.map(({ _count, helpfulVotes, ...review }) => ({
        ...review,
        helpfulCount: _count.helpfulVotes,
        hasVoted: helpfulVotes.length > 0,
      }))
    );
  } catch (error) {
    console.error("Failed to fetch reviews:", error);

    return NextResponse.json(
      { error: "Failed to fetch reviews from database" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/reviews
 *
 * Reviews & Rating Domain Policy API Handler.
 * Needs a logged-in user (401 without one, 403 for a request from another site): the author is
 * the user of the session, never a `userId` from the body.
 * Creates a review, updates place average rating, and marks place visited.
 * Automatically enforces Domain Policy:
 * 1. A place found on the map that the catalog does not have yet is saved with the review, in the
 *    city whose area holds it. A place outside Porto, Paris and Berlin is refused (400, `OTHER_CITY`),
 *    and so is one without a name or a real position (400). The place is saved in the transaction of
 *    the review, so a review that fails saves no place.
 * 2. Persists the user review with star rating and optional comments (409 if the user already
 *    reviewed the place: one review per user and place).
 * 3. Triggers Visit Policy: Automatically marks the place as visited by the author.
 * 4. Recalculates arithmetic average rating and review counts.
 */
export async function POST(request: Request) {
  // Step 0: Only a logged-in user, from this site's own pages, may write.
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;
  const authorId = guard.user.id;

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    // Step 1: Validate the review input (US-C1-01, #38)
    const validation = validateReviewInput(body);
    if (!validation.ok) {
      const firstError =
        validation.errors.rating ||
        validation.errors.text ||
        validation.errors.priceLevel ||
        validation.errors.placeId ||
        "Invalid review input";
      return NextResponse.json(
        {
          error: firstError,
          errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const { placeId, rating, text, priceLevel } = validation.value;

    // Step 2: The place of the catalog, by its id or, for a place found by the search or on the map,
    // by its OpenStreetMap id: the review goes to that place, not to a second copy of it (ADR-011)
    const existingPlace = await findCatalogPlace(prisma, placeId);
    const targetPlaceId = existingPlace?.id ?? placeId;

    const rawPlace =
      typeof body === "object" && body !== null && "place" in body
        ? (body as { place?: Record<string, unknown> }).place
        : undefined;

    // A place found on the map that the catalog does not have yet: its data is checked and the city rule
    // of reviews chooses its city, the one whose area holds it. It is saved later, inside the transaction
    // of the review.
    let discovered: DiscoveredPlace | null = null;
    if (existingPlace === null) {
      const parsed = parseDiscoveredPlace(placeId, rawPlace, cityByArea);

      if (!parsed.ok && parsed.reason === "NO_DATA") {
        return NextResponse.json({ error: "Place not found" }, { status: 404 });
      }
      if (!parsed.ok && parsed.reason === "INVALID") {
        return NextResponse.json(
          { error: parsed.error, errors: { placeId: parsed.error } },
          { status: 400 }
        );
      }
      if (!parsed.ok) {
        return NextResponse.json(
          { error: parsed.error, reason: "OTHER_CITY" },
          { status: 400 }
        );
      }

      discovered = parsed.value;
    }

    // A user reviews a place only once (US-C1-01): the unique index of the database is the guarantee,
    // this check gives the clear answer first
    const alreadyReviewed = await prisma.review.findUnique({
      where: { userId_placeId: { userId: authorId, placeId: targetPlaceId } },
      select: { id: true },
    });
    if (alreadyReviewed) {
      return NextResponse.json(
        { error: ALREADY_REVIEWED_MESSAGE },
        { status: 409 }
      );
    }

    // Steps 3 to 5 are one transaction, so that a review is never saved without its place, the visit
    // and the new statistics of the place, and two changes to the reviews of one place run one after
    // the other
    const { newReview, updatedPlace } = await prisma.$transaction(
      async (tx) => {
        // Step 2b: Save the place found on the map. Two people reviewing the same new place at the same
        // moment both get the one place (ADR-011)
        const reviewedPlaceId =
          discovered === null
            ? targetPlaceId
            : (await saveDiscoveredPlace(tx, discovered)).id;

        // Step 3: Create the Review record
        const newReview = await tx.review.create({
          data: {
            userId: authorId,
            placeId: reviewedPlaceId,
            rating,
            text,
            priceLevel,
          },
          include: {
            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        });

        // Step 4: Domain policy — mark the place as visited
        await markPlaceVisited(tx, authorId, reviewedPlaceId);

        // Step 5: Domain policy — refresh place statistics (ADR-010)
        const updatedPlace = await refreshPlaceStats(tx, reviewedPlaceId);

        return { newReview, updatedPlace };
      }
    );

    return NextResponse.json(
      { review: newReview, place: updatedPlace },
      { status: 201 }
    );
  } catch (error) {
    // Two requests of the same user at once both pass the check above: the index refuses the second
    if (isRepeatedReviewError(error)) {
      return NextResponse.json(
        { error: ALREADY_REVIEWED_MESSAGE },
        { status: 409 }
      );
    }
    console.error("Failed to post review:", error);

    return NextResponse.json(
      { error: "Internal server error posting review" },
      { status: 500 }
    );
  }
}

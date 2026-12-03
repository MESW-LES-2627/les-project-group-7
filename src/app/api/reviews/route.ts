import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { validateReviewInput } from "@/domain/reviews/review-validation";
import {
  ALREADY_REVIEWED_MESSAGE,
  isRepeatedReviewError,
} from "@/domain/reviews/one-review-rule";
import { osmIdFromDiscoveredPlaceId, osmPriceLevelOf } from "@/domain/osm/osm";
import { cityContaining, cityNamesText } from "@/domain/osm/city-areas";
import {
  parseDiscoveredPlace,
  type DiscoveredPlace,
} from "@/domain/osm/discovered-place";
import { refreshPlaceStats, markPlaceVisited } from "@/lib/place-stats";

/** The answer to a review of a place found on the map outside the cities the app supports. */
const OUTSIDE_CITIES_MESSAGE = `For now only places in ${cityNamesText()} can be reviewed`;

/**
 * GET /api/reviews?placeId={id}
 * Retrieves reviews history for a place, sorted with newest first.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const placeId = searchParams.get("placeId");

    if (!placeId) {
      return NextResponse.json(
        { error: "placeId query parameter is required" },
        { status: 400 }
      );
    }

    const reviews = await prisma.review.findMany({
      where: { placeId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(reviews);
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

    // Step 2: On-the-fly ingestion of an OpenStreetMap place (if it is not in the database yet)
    let targetPlaceId: string = placeId;
    let existingPlace = await prisma.place.findUnique({
      where: { id: placeId },
    });

    // A place found by the search or on the map can already be in the catalog, imported with the
    // same OpenStreetMap id: the review goes to that place, not to a second copy of it
    if (!existingPlace && typeof placeId === "string") {
      const osmId = osmIdFromDiscoveredPlaceId(placeId);
      const sameOsmPlace = osmId
        ? await prisma.place.findUnique({ where: { osmId } })
        : null;
      if (sameOsmPlace) {
        existingPlace = sameOsmPlace;
        targetPlaceId = sameOsmPlace.id;
      }
    }

    const rawPlace =
      typeof body === "object" && body !== null && "place" in body
        ? (body as { place?: Record<string, unknown> }).place
        : undefined;

    // A place found on the map that the catalog does not have yet: its data is checked and it goes to
    // the city whose area holds it. It is saved later, inside the transaction of the review.
    let discovered: { place: DiscoveredPlace; cityId: string } | null = null;
    if (!existingPlace) {
      const city =
        typeof rawPlace?.latitude === "number" &&
        typeof rawPlace?.longitude === "number"
          ? cityContaining(rawPlace.latitude, rawPlace.longitude)
          : null;
      const parsed = parseDiscoveredPlace(
        placeId,
        rawPlace,
        city?.area ?? null
      );

      if (!parsed.ok && parsed.reason === "NO_DATA") {
        return NextResponse.json({ error: "Place not found" }, { status: 404 });
      }
      if (!parsed.ok && parsed.reason === "INVALID") {
        return NextResponse.json(
          { error: parsed.error, errors: { placeId: parsed.error } },
          { status: 400 }
        );
      }
      if (!parsed.ok || city === null) {
        return NextResponse.json(
          { error: OUTSIDE_CITIES_MESSAGE, reason: "OTHER_CITY" },
          { status: 400 }
        );
      }

      discovered = { place: parsed.value, cityId: city.cityId };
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
        // moment do not collide: the second insert is skipped and both reviews go to the one place
        // (a plain insert that failed would abort the transaction, ADR-011).
        if (discovered !== null) {
          await tx.place.createMany({
            data: [
              {
                ...discovered.place,
                // What OpenStreetMap says about the price (FREE or nothing): reviews never change it
                osmPriceLevel: osmPriceLevelOf(discovered.place.priceLevel),
                cityId: discovered.cityId,
                source: "LAZY_OSM",
              },
            ],
            skipDuplicates: true,
          });
        }

        // Step 3: Create the Review record
        const newReview = await tx.review.create({
          data: {
            userId: authorId,
            placeId: targetPlaceId,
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
        await markPlaceVisited(tx, authorId, targetPlaceId);

        // Step 5: Domain policy — refresh place statistics (ADR-010)
        const updatedPlace = await refreshPlaceStats(tx, targetPlaceId);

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

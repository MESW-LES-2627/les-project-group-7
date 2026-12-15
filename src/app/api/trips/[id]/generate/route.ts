import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { validateGenerationInput } from "@/domain/itinerary/generation-input";
import {
  generateAndSaveItinerary,
  HAS_STOPS_MESSAGE,
  NO_PLACES_MESSAGE,
} from "@/lib/generate-itinerary";
import { generationRefusalResponse } from "@/lib/generation-settings";
import { toStopResponse } from "@/domain/itinerary/stop-response";
import { runGenerator } from "@/lib/run-generator";
import {
  readJsonObject,
  stopsFailure,
  STOPS_TRANSACTION,
  tripNotFound,
} from "@/lib/trip-stops";

/**
 * POST /api/trips/[id]/generate
 *
 * Generates the itinerary of a trip and saves it (US-E8-01, #76). Body: `budgetLevel` (€, €€ or €€€),
 * `dayStart` and `dayEnd` ("HH:mm") and `types` (a list of categories of place), all required (see
 * `validateGenerationInput`), and `replace: true` when the person confirmed that the stops the trip
 * has are replaced (AC9).
 *
 * - 200 with `stops` (all the stops of the trip in order) and the settings the generation saved: the
 *   budget level and the hour limits. The mode of the itinerary becomes `GENERATED`.
 * - 400 with `errors` for a wrong or missing field: nothing is generated or saved (AC10, AC11).
 * - 404 when there is no such trip, or it is another user's.
 * - 409 with `reason: "HAS_STOPS"` and `stopCount` when the trip has stops and `replace` is not
 *   `true`: nothing is changed.
 * - 422 with `reason: "NO_PLACES"` when no place was found to plan: nothing is changed.
 *
 * Needs a logged-in user (401 without one). The stops are replaced and the settings saved in one
 * transaction, so a generation is saved whole or not at all.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  const body = await readJsonObject(request);
  if (body === null) {
    return NextResponse.json(
      { error: "Send the generation as a JSON object" },
      { status: 400 }
    );
  }

  const validation = validateGenerationInput(body);
  if (!validation.ok) {
    return generationRefusalResponse(validation.errors);
  }

  try {
    const { id } = await params;

    const result = await prisma.$transaction(
      (tx) =>
        generateAndSaveItinerary(tx, id, guard.user.id, validation.value, {
          replace: body.replace === true,
          generate: runGenerator,
        }),
      STOPS_TRANSACTION
    );

    if (result.ok) {
      const { budgetLevel, dayStart, dayEnd } = validation.value;
      return NextResponse.json({
        stops: result.stops.map(toStopResponse),
        settings: { budgetLevel, dayStart, dayEnd },
        leftOut: result.leftOut,
      });
    }

    switch (result.reason) {
      case "NO_TRIP":
        return tripNotFound();
      case "HAS_STOPS":
        return NextResponse.json(
          {
            error: HAS_STOPS_MESSAGE,
            reason: "HAS_STOPS",
            stopCount: result.stopCount,
          },
          { status: 409 }
        );
      case "NO_PLACES":
        return NextResponse.json(
          { error: NO_PLACES_MESSAGE, reason: "NO_PLACES" },
          { status: 422 }
        );
    }
  } catch (error) {
    return stopsFailure(error, "generate the itinerary");
  }
}

import { NextResponse } from "next/server";
import type {
  GenerationInput,
  GenerationValidation,
} from "@/domain/itinerary/generation-input";
import type { StopsTransaction } from "@/lib/trip-stops";

/**
 * What a generation saves on the itinerary besides the stops (US-E8-01, #147).
 *
 * The budget level and the hour limits are saved as the settings of the itinerary, so the warnings of
 * US-E6-01 and US-E6-02 use what the generation used, and the mode becomes `GENERATED`. The types are
 * only an input of the generator and are not saved (AC12).
 *
 * It is meant to run in the same transaction that replaces the stops, after `lockItinerary`, so a
 * generation is saved whole or not at all.
 */
export async function saveGenerationSettings(
  tx: StopsTransaction,
  tripId: string,
  input: GenerationInput
): Promise<void> {
  await tx.itinerary.update({
    where: { tripId },
    data: {
      mode: "GENERATED",
      budgetLevel: input.budgetLevel,
      dayStart: input.dayStart,
      dayEnd: input.dayEnd,
    },
  });
}

/**
 * The 400 answer for an input that was refused: the first message in `error` and one message for each
 * wrong field in `errors`, the same shape as `PUT /api/trips/[id]/itinerary`.
 */
export function generationRefusalResponse(
  errors: Extract<GenerationValidation, { ok: false }>["errors"]
): Response {
  const [firstError] = Object.values(errors);
  return NextResponse.json({ error: firstError, errors }, { status: 400 });
}

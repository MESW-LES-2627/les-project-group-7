import {
  GENERIC_STOP_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  type EditorStop,
} from "@/domain/itinerary/itinerary-editor";
import type { GenerationInput } from "@/domain/itinerary/generation-input";
import {
  validateItinerarySettings,
  type ItinerarySettings,
} from "@/domain/itinerary/itinerary-settings";

/**
 * The request of the Generate panel (US-E8-01, #76): `POST /api/trips/[id]/generate`.
 *
 * - `ok`: the stops of the trip as they are now, the settings the generation saved and the wishlist
 *   places that fit no day (`leftOut`).
 * - `has-stops`: the trip has stops and `replace` was not sent (AC9): ask the person, then send it again
 *   with `replace: true`. Nothing was changed.
 * - `error`: nothing was generated or saved. `errors` has a message for each wrong field when the
 *   server refused the input (AC11).
 */
export type GenerationRequestResult =
  | {
      ok: true;
      stops: EditorStop[];
      settings: ItinerarySettings;
      /** Wishlist places that fit no day (they are not in `stops`). */
      leftOut: { id: string; name: string }[];
    }
  | { ok: false; kind: "has-stops"; stopCount: number }
  | {
      ok: false;
      kind: "error";
      message: string;
      errors: Partial<Record<keyof GenerationInput, string>>;
    };

type RequestError = Extract<GenerationRequestResult, { kind: "error" }>;

const FAILURE: RequestError = {
  ok: false,
  kind: "error",
  message: "Could not generate the itinerary. Try again.",
  errors: {},
};

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function requestGeneration(
  tripId: string,
  input: GenerationInput,
  replace: boolean
): Promise<GenerationRequestResult> {
  try {
    const response = await fetch(
      `/api/trips/${encodeURIComponent(tripId)}/generate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, replace }),
      }
    );
    const data = (await readBody(response)) as {
      error?: unknown;
      errors?: unknown;
      reason?: unknown;
      stopCount?: unknown;
      stops?: unknown;
      settings?: unknown;
      leftOut?: unknown;
    } | null;

    if (response.status === 401) {
      return { ...FAILURE, message: SESSION_EXPIRED_MESSAGE };
    }

    if (
      response.status === 409 &&
      data?.reason === "HAS_STOPS" &&
      typeof data.stopCount === "number"
    ) {
      return { ok: false, kind: "has-stops", stopCount: data.stopCount };
    }

    if (!response.ok) {
      return {
        ok: false,
        kind: "error",
        message:
          typeof data?.error === "string" ? data.error : GENERIC_STOP_MESSAGE,
        errors:
          typeof data?.errors === "object" && data.errors !== null
            ? (data.errors as Partial<Record<keyof GenerationInput, string>>)
            : {},
      };
    }

    const settings = validateItinerarySettings(data?.settings);
    if (!Array.isArray(data?.stops) || !settings.ok) return FAILURE;

    return {
      ok: true,
      stops: data.stops as EditorStop[],
      settings: settings.value,
      leftOut: Array.isArray(data.leftOut)
        ? data.leftOut.filter(
            (place): place is { id: string; name: string } =>
              typeof place?.id === "string" && typeof place?.name === "string"
          )
        : [],
    };
  } catch {
    return FAILURE;
  }
}

import { SESSION_EXPIRED_MESSAGE } from "@/domain/itinerary/itinerary-editor";
import {
  validateItinerarySettings,
  type ItinerarySettings,
} from "@/domain/itinerary/itinerary-settings";

type SaveSettingsResult =
  { ok: true; settings: ItinerarySettings } | { ok: false; message: string };

const SAVE_FAILURE = {
  ok: false,
  message: "Could not save your limits. Try again.",
} as const;

export async function saveItinerarySettings(
  tripId: string,
  settings: ItinerarySettings
): Promise<SaveSettingsResult> {
  try {
    const response = await fetch(
      `/api/trips/${encodeURIComponent(tripId)}/itinerary`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      }
    );

    if (response.status === 401) {
      return { ok: false, message: SESSION_EXPIRED_MESSAGE };
    }
    if (!response.ok) return SAVE_FAILURE;

    const saved = validateItinerarySettings(await response.json());
    return saved.ok ? { ok: true, settings: saved.value } : SAVE_FAILURE;
  } catch {
    return SAVE_FAILURE;
  }
}

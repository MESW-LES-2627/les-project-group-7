/**
 * The duration of a stop, in minutes.
 *
 * It is a whole number of 15-minute steps, from 15 minutes to 12 hours. `null` means the person set
 * none, and the default of the place category is used instead.
 */

export const MIN_DURATION_MINUTES = 15;
export const MAX_DURATION_MINUTES = 720;
export const DURATION_STEP_MINUTES = 15;

export const DURATION_ERROR =
  "Use a duration from 15 minutes to 12 hours, in steps of 15 minutes";

export type DurationResult =
  { ok: true; value: number | null } | { ok: false; error: string };

// Keys are the PlaceCategory values of the catalog.
const DEFAULT_DURATION_MINUTES: Record<string, number> = {
  MUSEUM: 120,
  MONUMENT: 60,
  PARK: 60,
  RESTAURANT: 90,
  BAR: 60,
  CAFE: 45,
  OTHER: 60,
};

const FALLBACK_DURATION_MINUTES = 60;

/**
 * Reads a duration that is optional: `null` or `undefined` means no duration. Anything else has to
 * be a whole number of minutes, a multiple of 15, from 15 to 720.
 *
 * @returns the minutes as they are saved, `null` for no duration, or an error message
 */
export function parseDurationMinutes(value: unknown): DurationResult {
  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < MIN_DURATION_MINUTES ||
    value > MAX_DURATION_MINUTES ||
    value % DURATION_STEP_MINUTES !== 0
  ) {
    return { ok: false, error: DURATION_ERROR };
  }

  return { ok: true, value };
}

/** The duration a stop gets when the person set none, by the category of its place. */
export function defaultDurationMinutes(category: string): number {
  return DEFAULT_DURATION_MINUTES[category] ?? FALLBACK_DURATION_MINUTES;
}

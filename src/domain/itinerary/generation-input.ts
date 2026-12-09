import { PlaceCategory } from "@prisma/client";
import {
  BUDGET_LEVEL_ERROR,
  isBudgetLevel,
  NOT_AN_OBJECT_ERROR,
  validateItinerarySettings,
  type BudgetLevel,
  type ItinerarySettings,
} from "./itinerary-settings";

/**
 * The input of a generation (US-E8-01, #147): what the person gives when they press "Generate
 * itinerary", checked on the server before anything is generated or saved.
 *
 * - The budget level is required and has no default: without it nothing is generated (AC10).
 * - The hour limits are the same ones as the settings of the itinerary (US-E4-01): a time "HH:mm", the
 *   start before the end. Here they are required too, because the generator needs a window for the day.
 *   The Generate panel starts with `DEFAULT_DAY_START` and `DEFAULT_DAY_END`, which the person can change.
 * - The types are the categories of place to choose from: at least one (AC11), each one a real category.
 *   They are used only for the generation and are not saved (AC12).
 */

/** The hour limits the Generate panel starts with (AC10). */
export const DEFAULT_DAY_START = "09:00";
export const DEFAULT_DAY_END = "20:00";

/** All the types of place a generation can use: the seven categories, also `OTHER` (AC10). */
export const GENERATION_TYPES: readonly PlaceCategory[] =
  Object.values(PlaceCategory);

export interface GenerationInput {
  budgetLevel: BudgetLevel;
  dayStart: string;
  dayEnd: string;
  /** Without repeats, in the order of `GENERATION_TYPES`, so the same choice is always the same list. */
  types: PlaceCategory[];
}

export type GenerationField = keyof GenerationInput;

export type GenerationValidation =
  | { ok: true; value: GenerationInput }
  | { ok: false; errors: Partial<Record<GenerationField, string>> };

export const BUDGET_REQUIRED_ERROR =
  "Choose a budget level of €, €€ or €€€ to generate";

export const HOUR_REQUIRED_ERROR =
  "Give a time of the day like 09:00: the generator needs the hours of the day";

export const TYPES_REQUIRED_ERROR = "Choose at least one type of place";

export const TYPES_NOT_A_LIST_ERROR = "Send the types of place as a list";

export function unknownTypeError(type: unknown): string {
  return `Unknown type of place: ${String(type)}`;
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function isPlaceCategory(value: unknown): value is PlaceCategory {
  return (
    typeof value === "string" && (GENERATION_TYPES as string[]).includes(value)
  );
}

/**
 * Checks the input of a generation: `budgetLevel`, `dayStart`, `dayEnd` and `types`.
 *
 * @returns the input as it is used, or one error message for each wrong field
 */
export function validateGenerationInput(body: unknown): GenerationValidation {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {
      ok: false,
      errors: {
        budgetLevel: NOT_AN_OBJECT_ERROR,
        dayStart: NOT_AN_OBJECT_ERROR,
        dayEnd: NOT_AN_OBJECT_ERROR,
        types: NOT_AN_OBJECT_ERROR,
      },
    };
  }

  const input = body as Record<string, unknown>;
  const errors: Partial<Record<GenerationField, string>> = {};

  // The budget level: required
  let budgetLevel: BudgetLevel | null = null;
  if (isEmpty(input.budgetLevel)) {
    errors.budgetLevel = BUDGET_REQUIRED_ERROR;
  } else if (isBudgetLevel(input.budgetLevel)) {
    budgetLevel = input.budgetLevel;
  } else {
    errors.budgetLevel = BUDGET_LEVEL_ERROR;
  }

  // The hour limits: the rules of the settings of the itinerary, and both are required
  const settings = validateItinerarySettings({
    budgetLevel: null,
    dayStart: isEmpty(input.dayStart) ? null : input.dayStart,
    dayEnd: isEmpty(input.dayEnd) ? null : input.dayEnd,
  });
  const hours: Pick<ItinerarySettings, "dayStart" | "dayEnd"> = settings.ok
    ? settings.value
    : { dayStart: null, dayEnd: null };
  for (const field of ["dayStart", "dayEnd"] as const) {
    if (!settings.ok && settings.errors[field]) {
      errors[field] = settings.errors[field];
    } else if (isEmpty(input[field])) {
      errors[field] = HOUR_REQUIRED_ERROR;
    }
  }

  // The types: a list of real categories, at least one
  let types: PlaceCategory[] = [];
  if (!Array.isArray(input.types)) {
    errors.types = isEmpty(input.types)
      ? TYPES_REQUIRED_ERROR
      : TYPES_NOT_A_LIST_ERROR;
  } else if (input.types.length === 0) {
    errors.types = TYPES_REQUIRED_ERROR;
  } else {
    const chosen: unknown[] = input.types;
    const wrong = chosen.findIndex((type) => !isPlaceCategory(type));
    if (wrong >= 0) {
      errors.types = unknownTypeError(chosen[wrong]);
    } else {
      types = GENERATION_TYPES.filter((type) => chosen.includes(type));
    }
  }

  if (
    Object.keys(errors).length > 0 ||
    budgetLevel === null ||
    hours.dayStart === null ||
    hours.dayEnd === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      budgetLevel,
      dayStart: hours.dayStart,
      dayEnd: hours.dayEnd,
      types,
    },
  };
}

/**
 * List input validation rules (US-D2-01, #47).
 *
 * Pure function checking create/rename requests for custom bookmark lists:
 * trims the list name, requires it to be non-empty, caps it at 60 characters,
 * and rejects client-supplied ownership.
 */
export const LIST_NAME_MAX_LENGTH = 60;

export type SavedListInput = {
  name: string;
};

type ValidationResult =
  | { ok: true; value: SavedListInput }
  | { ok: false; errors: Record<string, string> };

/** Validates the JSON body for creating or renaming a custom list. */
export function validateSavedListInput(body: unknown): ValidationResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {
      ok: false,
      errors: { body: "Invalid request body" },
    };
  }

  const input = body as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const name = typeof input.name === "string" ? input.name.trim() : "";

  if (!name) {
    errors.name = "Give the list a name";
  } else if (name.length > LIST_NAME_MAX_LENGTH) {
    errors.name = `The name can have ${LIST_NAME_MAX_LENGTH} characters at most`;
  }

  if ("userId" in input) {
    errors.userId = "userId cannot be provided";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: { name },
  };
}

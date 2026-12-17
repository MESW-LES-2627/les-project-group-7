/**
 * Validation rules for adding or removing a place in a custom bookmark list (US-D2-02, #50).
 */
export type ListEntryInput = {
  placeId: string;
};

type ValidationResult =
  | { ok: true; value: ListEntryInput }
  | { ok: false; errors: Record<string, string> };

/** Validates the JSON body for adding or removing a place from a custom list. */
export function validateListEntryInput(body: unknown): ValidationResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {
      ok: false,
      errors: { body: "Invalid request body" },
    };
  }

  const input = body as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const placeId = typeof input.placeId === "string" ? input.placeId.trim() : "";

  if (!placeId) {
    errors.placeId = "placeId is required";
  }

  if ("userId" in input) {
    errors.userId = "userId cannot be provided";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: { placeId },
  };
}

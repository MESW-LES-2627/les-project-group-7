import { describe, expect, it } from "vitest";
import {
  LIST_NAME_MAX_LENGTH,
  validateSavedListInput,
} from "./saved-list-validation";

describe("validateSavedListInput", () => {
  it("accepts a valid list name", () => {
    const result = validateSavedListInput({ name: "Coffee spots" });

    expect(result).toEqual({
      ok: true,
      value: { name: "Coffee spots" },
    });
  });

  it("trims leading and trailing spaces", () => {
    const result = validateSavedListInput({ name: "  Weekend cafes  " });

    expect(result).toEqual({
      ok: true,
      value: { name: "Weekend cafes" },
    });
  });

  it("accepts a 60-character name, including when padding spaces are trimmed", () => {
    const exact = "a".repeat(LIST_NAME_MAX_LENGTH);

    expect(validateSavedListInput({ name: exact })).toEqual({
      ok: true,
      value: { name: exact },
    });
    expect(validateSavedListInput({ name: `  ${exact}  ` })).toEqual({
      ok: true,
      value: { name: exact },
    });
  });

  it("rejects a 61-character name", () => {
    const result = validateSavedListInput({
      name: "a".repeat(LIST_NAME_MAX_LENGTH + 1),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toBeDefined();
    }
  });

  it("rejects an empty name or only spaces", () => {
    for (const name of ["", "   ", "\t\n"]) {
      const result = validateSavedListInput({ name });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.name).toBeDefined();
      }
    }
  });

  it("rejects missing or non-string name", () => {
    for (const body of [{}, { name: null }, { name: 123 }]) {
      const result = validateSavedListInput(body);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.name).toBeDefined();
      }
    }
  });

  it("rejects a userId supplied by the client", () => {
    const result = validateSavedListInput({
      name: "Coffee spots",
      userId: "another-user",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.userId).toBeDefined();
    }
  });

  it("rejects null, arrays, and non-object bodies", () => {
    expect(validateSavedListInput(null).ok).toBe(false);
    expect(validateSavedListInput([]).ok).toBe(false);
    expect(validateSavedListInput("Coffee spots").ok).toBe(false);
  });
});

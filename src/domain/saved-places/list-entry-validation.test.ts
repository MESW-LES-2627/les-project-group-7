import { describe, expect, it } from "vitest";
import { validateListEntryInput } from "./list-entry-validation";

describe("validateListEntryInput", () => {
  it("accepts a valid placeId", () => {
    expect(validateListEntryInput({ placeId: "place-1" })).toEqual({
      ok: true,
      value: { placeId: "place-1" },
    });
  });

  it("trims whitespace around placeId", () => {
    expect(validateListEntryInput({ placeId: "  place-1  " })).toEqual({
      ok: true,
      value: { placeId: "place-1" },
    });
  });

  it("rejects missing, empty, or non-string placeId", () => {
    for (const body of [
      {},
      { placeId: "" },
      { placeId: "   " },
      { placeId: 42 },
    ]) {
      const result = validateListEntryInput(body);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.placeId).toBeDefined();
      }
    }
  });

  it("rejects a client-supplied userId", () => {
    const result = validateListEntryInput({
      placeId: "place-1",
      userId: "user-2",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.userId).toBeDefined();
    }
  });

  it("rejects non-object bodies", () => {
    for (const body of [null, [], "place-1", 123]) {
      expect(validateListEntryInput(body).ok).toBe(false);
    }
  });
});

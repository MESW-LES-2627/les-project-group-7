import { describe, expect, it } from "vitest";
import {
  BUDGET_REQUIRED_ERROR,
  DEFAULT_DAY_END,
  DEFAULT_DAY_START,
  GENERATION_TYPES,
  HOUR_REQUIRED_ERROR,
  TYPES_NOT_A_LIST_ERROR,
  TYPES_REQUIRED_ERROR,
  unknownTypeError,
  validateGenerationInput,
} from "./generation-input";
import {
  BUDGET_LEVEL_ERROR,
  HOUR_ORDER_ERROR,
  NOT_AN_OBJECT_ERROR,
} from "./itinerary-settings";
import { VISIT_TIME_ERROR } from "./visit-time";

const valid = {
  budgetLevel: "€€",
  dayStart: "09:00",
  dayEnd: "20:00",
  types: ["MUSEUM", "RESTAURANT"],
};

function errorsOf(body: unknown) {
  const result = validateGenerationInput(body);
  if (result.ok) throw new Error("expected the input to be refused");
  return result.errors;
}

// @covers US-E8-01 AC10 AC11
describe("the defaults of the Generate panel", () => {
  it("are 09:00 to 22:00 and pass the validation themselves", () => {
    expect(DEFAULT_DAY_START).toBe("09:00");
    expect(DEFAULT_DAY_END).toBe("22:00");
    expect(
      validateGenerationInput({
        ...valid,
        dayStart: DEFAULT_DAY_START,
        dayEnd: DEFAULT_DAY_END,
      }).ok
    ).toBe(true);
  });

  it("offer the seven categories, also OTHER", () => {
    expect([...GENERATION_TYPES].sort()).toEqual([
      "BAR",
      "CAFE",
      "MONUMENT",
      "MUSEUM",
      "OTHER",
      "PARK",
      "RESTAURANT",
    ]);
  });
});

describe("validateGenerationInput: a valid input", () => {
  it("is accepted and returned as it is used", () => {
    expect(validateGenerationInput(valid)).toEqual({
      ok: true,
      value: {
        budgetLevel: "€€",
        dayStart: "09:00",
        dayEnd: "20:00",
        types: ["RESTAURANT", "MUSEUM"],
      },
    });
  });

  it("accepts each budget level", () => {
    for (const budgetLevel of ["€", "€€", "€€€"]) {
      expect(validateGenerationInput({ ...valid, budgetLevel }).ok).toBe(true);
    }
  });

  it("accepts all the types, and just one", () => {
    expect(
      validateGenerationInput({ ...valid, types: GENERATION_TYPES }).ok
    ).toBe(true);
    expect(validateGenerationInput({ ...valid, types: ["OTHER"] }).ok).toBe(
      true
    );
  });

  it("puts the types in the order of the categories and drops the repeats", () => {
    const result = validateGenerationInput({
      ...valid,
      types: ["PARK", "MUSEUM", "PARK", "RESTAURANT"],
    });
    expect(result.ok && result.value.types).toEqual([
      "RESTAURANT",
      "MUSEUM",
      "PARK",
    ]);
  });

  it("ignores any other field of the body", () => {
    const result = validateGenerationInput({ ...valid, mode: "MANUAL", x: 1 });
    expect(result.ok && Object.keys(result.value).sort()).toEqual([
      "budgetLevel",
      "dayEnd",
      "dayStart",
      "types",
    ]);
  });
});

describe("validateGenerationInput: the budget level is required (AC10)", () => {
  it("refuses a missing, null or empty budget", () => {
    const { budgetLevel: _removed, ...withoutBudget } = valid;
    for (const body of [
      withoutBudget,
      { ...valid, budgetLevel: null },
      { ...valid, budgetLevel: "" },
    ]) {
      expect(errorsOf(body)).toEqual({ budgetLevel: BUDGET_REQUIRED_ERROR });
    }
  });

  it("refuses anything that is not €, €€ or €€€, FREE included", () => {
    for (const budgetLevel of ["FREE", "€€€€", "cheap", 2, {}]) {
      expect(errorsOf({ ...valid, budgetLevel })).toEqual({
        budgetLevel: BUDGET_LEVEL_ERROR,
      });
    }
  });
});

describe("validateGenerationInput: the hour limits (AC11)", () => {
  it("requires both, unlike the settings of the itinerary", () => {
    for (const empty of [undefined, null, ""]) {
      expect(errorsOf({ ...valid, dayStart: empty })).toEqual({
        dayStart: HOUR_REQUIRED_ERROR,
      });
      expect(errorsOf({ ...valid, dayEnd: empty })).toEqual({
        dayEnd: HOUR_REQUIRED_ERROR,
      });
    }
  });

  it("refuses a time that is not HH:mm", () => {
    for (const dayStart of ["9:00", "24:00", "09:60", "nine", 900]) {
      expect(errorsOf({ ...valid, dayStart })).toEqual({
        dayStart: VISIT_TIME_ERROR,
      });
    }
  });

  it("refuses a start that is not before the end, equal included", () => {
    expect(errorsOf({ ...valid, dayStart: "20:00", dayEnd: "09:00" })).toEqual({
      dayEnd: HOUR_ORDER_ERROR,
    });
    expect(errorsOf({ ...valid, dayStart: "09:00", dayEnd: "09:00" })).toEqual({
      dayEnd: HOUR_ORDER_ERROR,
    });
  });

  it("accepts a day that reaches 23:59 and one that starts at 00:00", () => {
    expect(
      validateGenerationInput({ ...valid, dayStart: "00:00", dayEnd: "23:59" })
        .ok
    ).toBe(true);
  });
});

describe("validateGenerationInput: at least one type (AC11)", () => {
  it("refuses a missing, null or empty list", () => {
    const { types: _removed, ...withoutTypes } = valid;
    for (const body of [
      withoutTypes,
      { ...valid, types: null },
      { ...valid, types: [] },
    ]) {
      expect(errorsOf(body)).toEqual({ types: TYPES_REQUIRED_ERROR });
    }
  });

  it("refuses a type that is not a list", () => {
    for (const types of ["MUSEUM", 1, {}]) {
      expect(errorsOf({ ...valid, types })).toEqual({
        types: TYPES_NOT_A_LIST_ERROR,
      });
    }
  });

  it("refuses an unknown type and names it", () => {
    expect(errorsOf({ ...valid, types: ["MUSEUM", "SPA"] })).toEqual({
      types: unknownTypeError("SPA"),
    });
  });

  it("refuses a list with something that is not a text, and a lower case name", () => {
    for (const types of [["MUSEUM", 3], ["museum"], [null], [undefined]]) {
      expect(errorsOf({ ...valid, types }).types).toBeDefined();
    }
  });
});

describe("validateGenerationInput: more than one mistake and a body that is not an object", () => {
  it("reports one message for each wrong field", () => {
    expect(
      errorsOf({
        budgetLevel: null,
        dayStart: "20:00",
        dayEnd: "09:00",
        types: [],
      })
    ).toEqual({
      budgetLevel: BUDGET_REQUIRED_ERROR,
      dayEnd: HOUR_ORDER_ERROR,
      types: TYPES_REQUIRED_ERROR,
    });
  });

  it("refuses a body that is not an object, with a message for every field", () => {
    for (const body of [null, undefined, "x", 1, [], [valid]]) {
      expect(errorsOf(body)).toEqual({
        budgetLevel: NOT_AN_OBJECT_ERROR,
        dayStart: NOT_AN_OBJECT_ERROR,
        dayEnd: NOT_AN_OBJECT_ERROR,
        types: NOT_AN_OBJECT_ERROR,
      });
    }
  });
});

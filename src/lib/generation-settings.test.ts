import { describe, expect, it, vi } from "vitest";
import {
  generationRefusalResponse,
  saveGenerationSettings,
} from "./generation-settings";
import type { GenerationInput } from "@/domain/itinerary/generation-input";
import type { StopsTransaction } from "@/lib/trip-stops";

const input: GenerationInput = {
  budgetLevel: "€€€",
  dayStart: "10:00",
  dayEnd: "22:30",
  types: ["RESTAURANT", "MUSEUM"],
};

// @covers US-E8-01 AC12
describe("saveGenerationSettings", () => {
  it("saves the budget level, the hour limits and the mode GENERATED on the itinerary of the trip", async () => {
    const update = vi.fn().mockResolvedValue({});
    const tx = { itinerary: { update } } as unknown as StopsTransaction;

    await saveGenerationSettings(tx, "trip-1", input);

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { tripId: "trip-1" },
      data: {
        mode: "GENERATED",
        budgetLevel: "€€€",
        dayStart: "10:00",
        dayEnd: "22:30",
      },
    });
  });

  it("does not save the types (AC12)", async () => {
    const update = vi.fn().mockResolvedValue({});
    const tx = { itinerary: { update } } as unknown as StopsTransaction;

    await saveGenerationSettings(tx, "trip-1", input);

    expect(Object.keys(update.mock.calls[0][0].data)).not.toContain("types");
  });

  it("lets the error of the database through, so the transaction rolls back", async () => {
    const update = vi.fn().mockRejectedValue(new Error("no itinerary"));
    const tx = { itinerary: { update } } as unknown as StopsTransaction;

    await expect(saveGenerationSettings(tx, "trip-1", input)).rejects.toThrow(
      "no itinerary"
    );
  });
});

describe("generationRefusalResponse", () => {
  it("answers 400 with the first message and one message for each field", async () => {
    const errors = { budgetLevel: "Budget?", types: "Types?" };
    const response = generationRefusalResponse(errors);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Budget?", errors });
  });
});

/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";

const requestGeneration = vi.hoisted(() => vi.fn());
vi.mock("@/lib/request-generation", () => ({ requestGeneration }));

import GeneratePanel from "./GeneratePanel";

const settings = { budgetLevel: "€€", dayStart: "09:00", dayEnd: "22:00" };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function setup(stopCount = 0) {
  const onGenerated = vi.fn();
  const user = userEvent.setup();
  render(
    <GeneratePanel
      tripId="t1"
      stopCount={stopCount}
      onGenerated={onGenerated}
    />
  );
  return { user, onGenerated };
}

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Generate itinerary" }));
}

const generateButton = () => screen.getByRole("button", { name: "Generate" });

// @covers US-E8-01 AC1 AC9 AC10 AC11
describe("the Generate panel", () => {
  it("opens with the hours 09:00 and 22:00 and every type chosen (AC10)", async () => {
    const { user } = setup();
    await open(user);

    expect(screen.getByLabelText("Day start")).toHaveProperty("value", "09:00");
    expect(screen.getByLabelText("Day end")).toHaveProperty("value", "22:00");
    const types = screen
      .getAllByRole("button", { pressed: true })
      .map((button) => button.textContent);
    expect(types).toEqual(
      expect.arrayContaining([
        "Monument",
        "Restaurant",
        "Museum",
        "Park",
        "Cafe",
        "Bar",
      ])
    );
  });

  it("has no budget level chosen, and the Generate button stays off until one is (AC10)", async () => {
    const { user } = setup();
    await open(user);

    for (const level of ["€", "€€", "€€€"]) {
      expect(
        screen.getByRole("button", { name: level }).getAttribute("aria-pressed")
      ).toBe("false");
    }
    expect(generateButton()).toHaveProperty("disabled", true);

    await user.click(screen.getByRole("button", { name: "€€" }));

    expect(generateButton()).toHaveProperty("disabled", false);
  });

  it("sends what was chosen and hands the result to the page", async () => {
    requestGeneration.mockResolvedValue({
      ok: true,
      stops: [],
      settings,
      leftOut: [{ id: "p1", name: "Serralves" }],
    });
    const { user, onGenerated } = setup();
    await open(user);

    await user.click(screen.getByRole("button", { name: "€€" }));
    await user.click(screen.getByRole("button", { name: "Bar" }));
    fireEvent.change(screen.getByLabelText("Day start"), {
      target: { value: "10:00" },
    });
    await user.click(generateButton());

    await waitFor(() => expect(onGenerated).toHaveBeenCalled());
    const [tripId, input, replace] = requestGeneration.mock.calls[0];
    expect(tripId).toBe("t1");
    expect(input).toMatchObject({
      budgetLevel: "€€",
      dayStart: "10:00",
      dayEnd: "22:00",
    });
    expect(input.types).not.toContain("BAR");
    expect(input.types).toContain("MUSEUM");
    expect(replace).toBe(false);
    expect(onGenerated).toHaveBeenCalledWith({
      stops: [],
      settings,
      leftOut: [{ id: "p1", name: "Serralves" }],
    });
  });

  it("shows an error and generates nothing when no type is chosen (AC11)", async () => {
    const { user } = setup();
    await open(user);
    await user.click(screen.getByRole("button", { name: "€" }));

    for (const button of screen.getAllByRole("button", { pressed: true })) {
      if (button.textContent !== "€") await user.click(button);
    }
    await user.click(generateButton());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Choose at least one type of place"
    );
    expect(requestGeneration).not.toHaveBeenCalled();
  });

  it("shows an error and generates nothing when the start is not before the end (AC11)", async () => {
    const { user } = setup();
    await open(user);
    await user.click(screen.getByRole("button", { name: "€" }));

    fireEvent.change(screen.getByLabelText("Day start"), {
      target: { value: "23:00" },
    });
    await user.click(generateButton());

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(requestGeneration).not.toHaveBeenCalled();
  });

  it("shows an error when an hour is empty (not a time of the day, AC11)", async () => {
    const { user } = setup();
    await open(user);
    await user.click(screen.getByRole("button", { name: "€" }));

    fireEvent.change(screen.getByLabelText("Day end"), {
      target: { value: "" },
    });
    await user.click(generateButton());

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(requestGeneration).not.toHaveBeenCalled();
  });

  it("shows the message of the server when it refuses, and keeps the panel open", async () => {
    requestGeneration.mockResolvedValue({
      ok: false,
      kind: "error",
      message: "No place of these types was found for this trip.",
      errors: {},
    });
    const { user, onGenerated } = setup();
    await open(user);
    await user.click(screen.getByRole("button", { name: "€" }));
    await user.click(generateButton());

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No place of these types"
    );
    expect(onGenerated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Day start")).toBeTruthy();
  });

  describe("a trip that already has stops (AC9)", () => {
    it("asks before it replaces them, and sends nothing until the person confirms", async () => {
      const { user } = setup(4);
      await open(user);
      await user.click(screen.getByRole("button", { name: "€€" }));
      await user.click(generateButton());

      expect(screen.getByText("Replace the stops of this trip?")).toBeTruthy();
      expect(screen.getByText(/This trip has 4 stops/)).toBeTruthy();
      expect(requestGeneration).not.toHaveBeenCalled();
    });

    it("replaces them only after the confirmation", async () => {
      requestGeneration.mockResolvedValue({
        ok: true,
        stops: [],
        settings,
        leftOut: [],
      });
      const { user, onGenerated } = setup(4);
      await open(user);
      await user.click(screen.getByRole("button", { name: "€€" }));
      await user.click(generateButton());
      await user.click(
        screen.getByRole("button", { name: "Replace and generate" })
      );

      await waitFor(() => expect(onGenerated).toHaveBeenCalled());
      expect(requestGeneration.mock.calls[0][2]).toBe(true);
    });

    it("goes back to the choices when the person cancels, and generates nothing", async () => {
      const { user } = setup(4);
      await open(user);
      await user.click(screen.getByRole("button", { name: "€€" }));
      await user.click(generateButton());
      await user.click(screen.getByRole("button", { name: "Back" }));

      expect(screen.getByLabelText("Day start")).toBeTruthy();
      expect(requestGeneration).not.toHaveBeenCalled();
    });

    it("asks too when the server says the trip has stops that this page did not know", async () => {
      requestGeneration.mockResolvedValueOnce({
        ok: false,
        kind: "has-stops",
        stopCount: 1,
      });
      const { user } = setup(0);
      await open(user);
      await user.click(screen.getByRole("button", { name: "€€" }));
      await user.click(generateButton());

      expect(await screen.findByText(/This trip has 1 stop\./)).toBeTruthy();
    });
  });

  it("opens again with the defaults, not with the last choices", async () => {
    const { user } = setup();
    await open(user);
    await user.click(screen.getByRole("button", { name: "€€€" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await open(user);

    expect(
      screen.getByRole("button", { name: "€€€" }).getAttribute("aria-pressed")
    ).toBe("false");
  });
});

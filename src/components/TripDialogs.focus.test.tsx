/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/app/trips/actions", () => ({ revalidateMyTrips: vi.fn() }));

const editTrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/edit-trip", () => ({ editTrip }));
const createTrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/create-trip", () => ({ createTrip }));

import EditTripDialog from "./EditTripDialog";
import CreateTripDialog from "./CreateTripDialog";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a trip form that the server refuses", () => {
  it("Edit trip: puts the focus on the first field with an error", async () => {
    editTrip.mockResolvedValue({
      status: "error",
      errors: { endDate: "The end date cannot be before the start date." },
      message: "",
    });
    const user = userEvent.setup();
    render(
      <EditTripDialog
        tripId="t1"
        name="Porto"
        startDate="2030-05-10"
        endDate="2030-05-12"
      />
    );

    await user.click(screen.getByRole("button", { name: "Edit trip" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const field = await screen.findByLabelText("End date");
    expect(document.activeElement).toBe(field);
  });

  it("Plan a trip: puts the focus on the first field with an error", async () => {
    createTrip.mockResolvedValue({
      ok: false,
      errors: { name: "Give the trip a name." },
      message: "",
    });
    const user = userEvent.setup();
    render(
      <CreateTripDialog
        cities={[{ id: "c1", name: "Porto", country: "Portugal" }]}
        loggedIn
      />
    );

    await user.click(screen.getByRole("button", { name: "Plan a trip" }));
    await user.click(screen.getByRole("button", { name: "Create trip" }));

    const field = await screen.findByLabelText("Name");
    expect(document.activeElement).toBe(field);
  });

  it("Edit trip: Go back from the removed days puts the focus on the form, not on the page", async () => {
    editTrip.mockResolvedValue({
      status: "confirm",
      days: [{ dayNumber: 3, date: "2030-05-12", stops: 2 }],
    });
    const user = userEvent.setup();
    render(
      <EditTripDialog
        tripId="t1"
        name="Porto"
        startDate="2030-05-10"
        endDate="2030-05-12"
      />
    );
    await user.click(screen.getByRole("button", { name: "Edit trip" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const goBack = await screen.findByRole("button", { name: "Go back" });
    expect(document.activeElement).toBe(goBack);

    await user.click(goBack);

    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  });
});

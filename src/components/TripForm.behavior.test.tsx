/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/trips/actions", () => ({
  revalidateMyTrips: vi.fn().mockResolvedValue(undefined),
}));
const createTrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/create-trip", () => ({ createTrip }));

import TripForm from "./TripForm";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const cities = [
  { id: "c1", name: "Porto", country: "Portugal" },
  { id: "c2", name: "Paris", country: "France" },
];

describe("TripForm: the list of cities and the calendars", () => {
  it("sends the city and the dates that were picked, the dates as year-month-day", async () => {
    createTrip.mockResolvedValue({ ok: true, id: "t9" });
    const user = userEvent.setup();
    render(<TripForm cities={cities} />);

    await user.type(screen.getByLabelText("Name"), "Weekend");
    await user.click(screen.getByRole("combobox", { name: "City" }));
    await user.click(screen.getByRole("option", { name: "Paris, France" }));
    await user.click(screen.getByRole("button", { name: /Start date/ }));
    await user.click(screen.getByRole("button", { name: /10 December 2026/ }));
    await user.click(screen.getByRole("button", { name: /End date/ }));
    await user.click(screen.getByRole("button", { name: /12 December 2026/ }));
    await user.click(screen.getByRole("button", { name: "Create trip" }));

    expect(createTrip).toHaveBeenCalledWith({
      name: "Weekend",
      cityId: "c2",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
    });
  });

  it("shows the dates as day, month, year and fills the end date with the start date", async () => {
    const user = userEvent.setup();
    render(<TripForm cities={cities} />);

    await user.click(screen.getByRole("button", { name: /Start date/ }));
    await user.click(screen.getByRole("button", { name: /10 December 2026/ }));

    expect(screen.getByRole("button", { name: /Start date/ }).textContent).toBe(
      "10/12/2026"
    );
    expect(screen.getByRole("button", { name: /End date/ }).textContent).toBe(
      "10/12/2026"
    );
  });
});

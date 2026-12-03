/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const deleteTrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/delete-trip", () => ({ deleteTrip }));

const revalidateMyTrips = vi.hoisted(() => vi.fn());
vi.mock("@/app/trips/actions", () => ({ revalidateMyTrips }));

import DeleteTripDialog from "./DeleteTripDialog";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function confirmDelete() {
  const user = userEvent.setup();
  render(<DeleteTripDialog tripId="t1" tripName="Weekend in Porto" />);
  await user.click(screen.getByRole("button", { name: "Delete trip" }));
  const dialog = screen.getByRole("dialog");
  await user.click(
    Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "Delete trip"
    )!
  );
}

describe("DeleteTripDialog", () => {
  it("goes to My trips, the same place as leaving the itinerary, with the list refreshed", async () => {
    deleteTrip.mockResolvedValue({ ok: true });
    revalidateMyTrips.mockResolvedValue(undefined);

    await confirmDelete();

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/trips"));
    expect(revalidateMyTrips).toHaveBeenCalled();
  });

  it("still leaves when clearing the list copy fails", async () => {
    deleteTrip.mockResolvedValue({ ok: true });
    revalidateMyTrips.mockRejectedValue(new Error("offline"));

    await confirmDelete();

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/trips"));
  });

  it("closes with Cancel, the same word as the other dialogs", async () => {
    const user = userEvent.setup();
    render(<DeleteTripDialog tripId="t1" tripName="Weekend in Porto" />);
    await user.click(screen.getByRole("button", { name: "Delete trip" }));

    expect(screen.queryByRole("button", { name: "Keep trip" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

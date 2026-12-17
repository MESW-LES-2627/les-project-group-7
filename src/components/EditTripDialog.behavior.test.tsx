/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const editTrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/edit-trip", () => ({ editTrip }));

const revalidateMyTrips = vi.hoisted(() => vi.fn());
vi.mock("@/app/trips/actions", () => ({ revalidateMyTrips }));

import EditTripDialog from "./EditTripDialog";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function openAndSave(newName = "Porto in May") {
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
  const name = screen.getByLabelText("Name");
  await user.clear(name);
  await user.type(name, newName);
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  return user;
}

describe("EditTripDialog: what happens when the person saves", () => {
  it("sends the new name with the dates it had, then refreshes the list and closes", async () => {
    editTrip.mockResolvedValue({ status: "saved" });
    revalidateMyTrips.mockResolvedValue(undefined);

    await openAndSave();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(editTrip).toHaveBeenCalledWith(
      "t1",
      { name: "Porto in May", startDate: "2030-05-10", endDate: "2030-05-12" },
      undefined
    );
    expect(revalidateMyTrips).toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("still closes when clearing the list copy fails", async () => {
    editTrip.mockResolvedValue({ status: "saved" });
    revalidateMyTrips.mockRejectedValue(new Error("offline"));

    await openAndSave();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.refresh).toHaveBeenCalled();
  });

  it("shows the message under the wrong field, marks it and puts the focus on it", async () => {
    editTrip.mockResolvedValue({
      status: "error",
      errors: { name: "Name is required" },
      message: "Name is required",
    });

    await openAndSave("x");

    const name = await screen.findByLabelText("Name");
    expect(screen.getByText("Name is required")).toBeTruthy();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(name.getAttribute("aria-describedby")).toBe("name-error");
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("shows the message of the whole form when no field is named, and keeps the dialog open", async () => {
    editTrip.mockResolvedValue({
      status: "error",
      errors: {},
      message: "Could not save the trip, try again",
    });

    await openAndSave();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not save the trip, try again"
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes with Cancel and starts again from the saved values when it is reopened", async () => {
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
    await user.type(screen.getByLabelText("Name"), " draft");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Edit trip" }));

    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Porto"
    );
    expect(editTrip).not.toHaveBeenCalled();
  });
});

describe("EditTripDialog: shorter dates that would remove days with stops", () => {
  const removal = {
    status: "confirm",
    days: [{ dayNumber: 3, date: "2030-05-12", stops: 2 }],
  };

  it("lists the days that go and does nothing until the person confirms", async () => {
    editTrip.mockResolvedValue(removal);

    await openAndSave();

    expect(
      await screen.findByRole("dialog", { name: "Remove these days?" })
    ).toBeTruthy();
    expect(screen.getByRole("listitem").textContent).toContain("2 stops");
    expect(editTrip).toHaveBeenCalledTimes(1);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("sends the number of stops that go as the confirmation", async () => {
    editTrip.mockResolvedValueOnce(removal).mockResolvedValueOnce({
      status: "saved",
    });
    revalidateMyTrips.mockResolvedValue(undefined);
    const user = await openAndSave();

    await user.click(
      await screen.findByRole("button", { name: "Remove days and save" })
    );

    await waitFor(() => expect(editTrip).toHaveBeenCalledTimes(2));
    expect(editTrip.mock.calls[1][2]).toBe(2);
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it("goes back to the form, with the name that was typed, when the person changes their mind", async () => {
    editTrip.mockResolvedValue(removal);
    const user = await openAndSave("Porto in May");

    await user.click(await screen.findByRole("button", { name: "Go back" }));

    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Porto in May"
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Name"))
    );
  });
});

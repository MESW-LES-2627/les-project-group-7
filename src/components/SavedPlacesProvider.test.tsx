/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SavedPlacesProvider, { useSavedPlaces } from "./SavedPlacesProvider";

const { fetchSavedPlaces, savePlace, removeSavedPlace } = vi.hoisted(() => ({
  fetchSavedPlaces: vi.fn(),
  savePlace: vi.fn(),
  removeSavedPlace: vi.fn(),
}));
vi.mock("@/lib/saved-places", () => ({
  fetchSavedPlaces,
  savePlace,
  removeSavedPlace,
}));

const PLACE = { id: "p1", name: "Ribeira", category: "PARK", reviewCount: 0 };
const SAVED = {
  type: "WISHLIST",
  savedAt: "2026-11-01T10:00:00Z",
  place: PLACE,
};

function Probe() {
  const ctx = useSavedPlaces();
  if (!ctx) return <p>no provider</p>;
  return (
    <div>
      <p data-testid="status">{ctx.status}</p>
      <p data-testid="saved">{ctx.isSaved("p1", "WISHLIST") ? "yes" : "no"}</p>
      <p data-testid="pending">
        {ctx.isPending("p1", "WISHLIST") ? "yes" : "no"}
      </p>
      <button onClick={() => void ctx.toggle(PLACE, "WISHLIST")}>toggle</button>
    </div>
  );
}

function setup(loggedIn = true) {
  render(
    <SavedPlacesProvider loggedIn={loggedIn}>
      <Probe />
    </SavedPlacesProvider>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  fetchSavedPlaces.mockResolvedValue({ ok: true, saved: [] });
});
afterEach(cleanup);

describe("SavedPlacesProvider", () => {
  it("is null outside the provider", () => {
    render(<Probe />);
    expect(screen.getByText("no provider")).toBeTruthy();
  });

  it("does not load anything for a visitor who is logged out", () => {
    setup(false);
    expect(screen.getByTestId("status").textContent).toBe("logged-out");
    expect(fetchSavedPlaces).not.toHaveBeenCalled();
  });

  it("loads the saved places of a logged-in person", async () => {
    fetchSavedPlaces.mockResolvedValue({ ok: true, saved: [SAVED] });
    setup();

    await waitFor(() =>
      expect(screen.getByTestId("status").textContent).toBe("ready")
    );
    expect(screen.getByTestId("saved").textContent).toBe("yes");
  });

  it("saves a place that is not saved, and removes it on the next toggle", async () => {
    savePlace.mockResolvedValue({ ok: true });
    removeSavedPlace.mockResolvedValue({ ok: true });
    setup();
    await waitFor(() =>
      expect(screen.getByTestId("status").textContent).toBe("ready")
    );

    await userEvent.click(screen.getByText("toggle"));
    await waitFor(() =>
      expect(screen.getByTestId("saved").textContent).toBe("yes")
    );
    expect(savePlace).toHaveBeenCalledWith("p1", "WISHLIST");

    await userEvent.click(screen.getByText("toggle"));
    await waitFor(() =>
      expect(screen.getByTestId("saved").textContent).toBe("no")
    );
    expect(removeSavedPlace).toHaveBeenCalledWith("p1", "WISHLIST");
  });

  it("shows the place as pending until the server answers, and ignores a second click", async () => {
    let finish: (v: { ok: true }) => void = () => {};
    savePlace.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    setup();
    await waitFor(() =>
      expect(screen.getByTestId("status").textContent).toBe("ready")
    );

    await userEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("pending").textContent).toBe("yes");
    await userEvent.click(screen.getByText("toggle"));
    expect(savePlace).toHaveBeenCalledTimes(1);

    finish({ ok: true });
    await waitFor(() =>
      expect(screen.getByTestId("pending").textContent).toBe("no")
    );
  });

  it("undoes the change and shows the message when the server refuses it", async () => {
    savePlace.mockResolvedValue({ ok: false, message: "Could not save" });
    setup();
    await waitFor(() =>
      expect(screen.getByTestId("status").textContent).toBe("ready")
    );

    await userEvent.click(screen.getByText("toggle"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Could not save"
    );
    expect(screen.getByTestId("saved").textContent).toBe("no");

    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the load error with Try again, which loads again", async () => {
    fetchSavedPlaces.mockResolvedValueOnce({ ok: false, message: "Offline" });
    setup();

    expect((await screen.findByRole("alert")).textContent).toContain("Offline");
    expect(screen.getByTestId("status").textContent).toBe("error");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() =>
      expect(screen.getByTestId("status").textContent).toBe("ready")
    );
    expect(fetchSavedPlaces).toHaveBeenCalledTimes(2);
  });

  it("does nothing on toggle before the list is ready", async () => {
    fetchSavedPlaces.mockReturnValue(new Promise(() => {}));
    setup();

    await userEvent.click(screen.getByText("toggle"));

    expect(savePlace).not.toHaveBeenCalled();
  });
});

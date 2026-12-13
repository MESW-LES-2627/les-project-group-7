/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TripError from "./error";

afterEach(cleanup);

describe("TripError", () => {
  it("tells the person the trip did not load and that the itinerary is safe", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<TripError error={new Error("boom")} reset={vi.fn()} />);

    expect(screen.getByRole("alert").textContent).toContain(
      "We could not load this trip"
    );
    expect(screen.getByText(/your itinerary is safe/)).toBeTruthy();
  });

  it("logs the error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");

    render(<TripError error={error} reset={vi.fn()} />);

    expect(log).toHaveBeenCalledWith(error);
  });

  it("tries again with reset, and links back to My trips", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    render(<TripError error={new Error("boom")} reset={reset} />);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(reset).toHaveBeenCalledTimes(1);
    expect(
      screen
        .getByRole("link", { name: "Back to My trips" })
        .getAttribute("href")
    ).toBe("/trips");
  });
});

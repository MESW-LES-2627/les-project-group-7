// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TripNotificationToggle from "./TripNotificationToggle";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("TripNotificationToggle", () => {
  it("sends POST /api/trips/notify immediately when enabled and shows confirmation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          email: "ana@example.com",
          tripCount: 2,
          mode: "smtp",
          previewUrl: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<TripNotificationToggle userId="u1" userEmail="ana@example.com" />);

    const toggle = screen.getByRole("button", {
      name: "Enable trip email notifications",
    });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    const user = userEvent.setup();
    await user.click(toggle);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/trips/notify", {
        method: "POST",
      });
    });

    expect(
      screen.getByRole("button", { name: "Disable trip email notifications" })
    ).toBeTruthy();
    expect(
      screen.getByText(/Sent your trip list to ana@example.com/i)
    ).toBeTruthy();
    expect(localStorage.getItem("trip-notifications-enabled:u1")).toBe("true");
  });

  it("keeps notifications disabled and shows an error when sending fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "SMTP unavailable" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TripNotificationToggle userId="u1" userEmail="ana@example.com" />);

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Enable trip email notifications" })
    );

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "SMTP unavailable"
      );
    });

    expect(
      screen.getByRole("button", { name: "Enable trip email notifications" })
    ).toBeTruthy();
    expect(localStorage.getItem("trip-notifications-enabled:u1")).toBeNull();
  });
});

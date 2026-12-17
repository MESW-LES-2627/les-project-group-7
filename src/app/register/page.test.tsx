/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RegisterPage from "./page";

const { replace, refresh } = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockClear();
  refresh.mockClear();
});

async function fillAndSubmit(
  values: { username: string; email: string; password: string },
  fetchMock?: ReturnType<typeof vi.fn>
) {
  if (fetchMock) vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(<RegisterPage />);
  await user.type(screen.getByLabelText("Username"), values.username);
  await user.type(screen.getByLabelText("E-mail"), values.email);
  await user.type(screen.getByLabelText("Password"), values.password);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

const VALID = {
  username: "ana",
  email: "ana@example.com",
  password: "secret123",
};

describe("Register page (#187, AC4)", () => {
  it("has a main region and a level 1 heading, like the other pages", () => {
    render(<RegisterPage />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: "Create your account" })
    ).toBeTruthy();
  });

  it("links to the login page, as the login page links here", () => {
    render(<RegisterPage />);

    expect(screen.getByText(/Already have an account\?/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Log in" }).getAttribute("href")
    ).toBe("/login");
  });

  it("shows a message under each wrong field and sends nothing", async () => {
    const fetchMock = vi.fn();
    await fillAndSubmit(
      { username: "a", email: "not-an-email", password: "short" },
      fetchMock
    );

    expect(await screen.findByText("Enter a valid e-mail")).toBeTruthy();
    const username = screen.getByLabelText("Username");
    expect(username.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Username must have 3 to 30/)).toBeTruthy();
    expect(screen.getByText(/Password must have 8 to 128/)).toBeTruthy();
    expect(username.getAttribute("aria-describedby")).toBe("username-error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the trimmed values and goes to the home page when the account is created", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 201 });
    await fillAndSubmit(
      { ...VALID, username: "  ana  ", email: "ANA@Example.com" },
      fetchMock
    );

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(refresh).toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/register");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(VALID);
    // The button stays off: a second click would post the same account again
    expect(
      screen.getByRole("button", { name: "Creating account…" })
    ).toHaveProperty("disabled", true);
  });

  it("shows the message of the server under the field it names, and lets the person try again", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 409,
      json: async () => ({
        errors: { username: "This username is already taken" },
      }),
    });
    await fillAndSubmit(VALID, fetchMock);

    expect(
      await screen.findByText("This username is already taken")
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Create account" })
    ).toHaveProperty("disabled", false);
  });

  it("shows a message for the whole form when the server names no field", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 500,
      json: async () => {
        throw new Error("not json");
      },
    });
    await fillAndSubmit(VALID, fetchMock);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent?.length).toBeGreaterThan(0);
    expect(replace).not.toHaveBeenCalled();
  });

  it("says the server could not be reached when the request fails", async () => {
    await fillAndSubmit(VALID, vi.fn().mockRejectedValue(new Error("offline")));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not reach the server, try again"
    );
  });
});

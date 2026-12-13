import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, redirect } = vi.hoisted(() => ({
  getSession: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect }));

import { redirectIfLoggedIn } from "./redirect-if-logged-in";

beforeEach(() => {
  getSession.mockReset();
  redirect.mockReset();
});

describe("redirectIfLoggedIn: the login and registration pages are for people who are not in (#187)", () => {
  it("sends a person who is logged in to the home page", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });

    await redirectIfLoggedIn();

    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("lets a person who is not logged in see the page", async () => {
    getSession.mockResolvedValue(null);

    await redirectIfLoggedIn();

    expect(redirect).not.toHaveBeenCalled();
  });

  it("shows the page, instead of an error, when the session cannot be read", async () => {
    getSession.mockRejectedValue(new Error("database down"));

    await redirectIfLoggedIn();

    expect(redirect).not.toHaveBeenCalled();
  });
});

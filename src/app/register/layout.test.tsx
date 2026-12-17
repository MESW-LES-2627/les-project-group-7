import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectIfLoggedIn } = vi.hoisted(() => ({
  redirectIfLoggedIn: vi.fn(),
}));
vi.mock("@/lib/redirect-if-logged-in", () => ({ redirectIfLoggedIn }));

import LoginLayout from "../login/layout";
import RegisterLayout from "./layout";

beforeEach(() => {
  redirectIfLoggedIn.mockReset();
});

describe.each([
  ["login", LoginLayout],
  ["register", RegisterLayout],
])("the %s layout", (_name, Layout) => {
  it("shows the page when the person is not logged in", async () => {
    redirectIfLoggedIn.mockResolvedValue(undefined);

    expect(await Layout({ children: "the form" })).toBe("the form");
  });

  it("shows nothing when the person is logged in, the redirect throws", async () => {
    redirectIfLoggedIn.mockImplementation(async () => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(Layout({ children: "the form" })).rejects.toThrow(
      "NEXT_REDIRECT"
    );
  });
});

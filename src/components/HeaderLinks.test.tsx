/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HeaderLinks, { isCurrentSection } from "./HeaderLinks";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/" } }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

afterEach(cleanup);

describe("isCurrentSection: which link of the header is the page shown (#187)", () => {
  it("is the link of the page and of the pages under it", () => {
    expect(isCurrentSection("/visited", "/visited")).toBe(true);
    expect(isCurrentSection("/trips/abc", "/trips")).toBe(true);
    expect(isCurrentSection("/my-places", "/my-places")).toBe(true);
  });

  it("is not a link that only starts with the same letters, or another page", () => {
    expect(isCurrentSection("/tripsy", "/trips")).toBe(false);
    expect(isCurrentSection("/", "/trips")).toBe(false);
    expect(isCurrentSection("/places/abc", "/my-places")).toBe(false);
  });
});

describe("HeaderLinks: the current page is marked (#187)", () => {
  it("marks the link of the page shown, for the eye and for screen readers, in light and dark", () => {
    pathname.current = "/visited";
    render(<HeaderLinks />);

    const history = screen.getByRole("link", { name: "History" });
    expect(history.getAttribute("aria-current")).toBe("page");
    expect(history.className).toContain("text-indigo-600");
    expect(history.className).toContain("dark:text-indigo-400");
    expect(history.className).toContain("underline");
    for (const name of ["My trips", "Saved"]) {
      expect(
        screen.getByRole("link", { name }).getAttribute("aria-current")
      ).toBeNull();
    }
  });

  it("marks My trips on the page of a trip", () => {
    pathname.current = "/trips/611b04af";
    render(<HeaderLinks />);

    expect(
      screen
        .getByRole("link", { name: "My trips" })
        .getAttribute("aria-current")
    ).toBe("page");
  });

  it("marks nothing on the home page", () => {
    pathname.current = "/";
    render(<HeaderLinks />);

    expect(document.querySelector('[aria-current="page"]')).toBeNull();
  });
});

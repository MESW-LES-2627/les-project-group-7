/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import NotFound from "./not-found";

afterEach(cleanup);

// @covers US-B4-01 AC5
describe("Place not found (#187)", () => {
  it("has a main region, a level 1 heading and a way back, like the page not found", () => {
    render(<NotFound />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: "Place not found" })
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Back to places" }).getAttribute("href")
    ).toBe("/");
  });
});

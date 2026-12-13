/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import OpenStreetMapAttribution from "./OpenStreetMapAttribution";

afterEach(cleanup);

// @covers US-P3-01 AC2
describe("OpenStreetMapAttribution", () => {
  it("credits the OpenStreetMap contributors with a link to the copyright page", () => {
    render(<OpenStreetMapAttribution />);

    const link = screen.getByRole("link", {
      name: "OpenStreetMap contributors",
    });
    expect(link.getAttribute("href")).toBe(
      "https://www.openstreetmap.org/copyright"
    );
    expect(link.getAttribute("rel")).toContain("noopener");
  });
});

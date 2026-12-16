/**
 * @vitest-environment jsdom
 */
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { getCategoryIcon, getNumberedIcon } from "./map-pins";

// @covers US-E4-01 AC27
describe("getNumberedIcon", () => {
  afterEach(() => document.body.replaceChildren());

  it("shows the number and keeps the colour of the category", () => {
    const icon = getNumberedIcon("MUSEUM", 3);
    expect(icon.options.html).toContain(">3<");
    expect(icon.options.html).toContain('fill="#7c3aed"');
    // the digit is dark (slate-900), not the category colour: amber, green and emerald fail 4.5:1 on white
    expect(icon.options.html).toMatch(/<span[^>]*color: #0f172a;/);
  });

  it("is shared by every pin with the same category and number", () => {
    expect(getNumberedIcon("CAFE", 2)).toBe(getNumberedIcon("CAFE", 2));
    expect(getNumberedIcon("CAFE", 2)).not.toBe(getNumberedIcon("CAFE", 3));
    expect(getNumberedIcon("CAFE", 2)).not.toBe(getNumberedIcon("BAR", 2));
  });

  it("leaves the plain pin of a category as it was", () => {
    expect(getCategoryIcon("CAFE").options.html).not.toContain("<text");
  });

  it("hides the digit from a screen reader, so the title stays the name of the pin", () => {
    // Leaflet puts the html inside an element with role=button and the title of the place
    const marker = document.createElement("div");
    marker.setAttribute("role", "button");
    marker.setAttribute("title", "Bocage");
    marker.innerHTML = getNumberedIcon("CAFE", 3).options.html as string;
    document.body.append(marker);

    expect(marker.querySelector("span")?.getAttribute("aria-hidden")).toBe(
      "true"
    );
    expect(screen.getByRole("button", { name: "Bocage" })).toBe(marker);
    expect(screen.queryByRole("button", { name: "3" })).toBeNull();
  });
});

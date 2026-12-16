/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import { LayoutToggle } from "./LayoutToggle";

afterEach(cleanup);

const NAMES = ["Plan and map side by side", "Map below the plan", "Map only"];

// @covers US-E4-01 AC24
describe("LayoutToggle", () => {
  it("shows three buttons and presses the chosen one", () => {
    render(<LayoutToggle value="map-below" onChange={() => {}} />);

    expect(screen.getAllByRole("radio")).toHaveLength(3);
    for (const name of NAMES) {
      const pressed = name === "Map below the plan";
      expect(
        screen.getByRole("radio", { name }).getAttribute("aria-checked")
      ).toBe(String(pressed));
    }
  });

  it("calls onChange with the layout of the clicked button", async () => {
    const onChange = vi.fn();
    render(<LayoutToggle value="side-by-side" onChange={onChange} />);

    await userEvent.click(
      screen.getByRole("radio", { name: "Map below the plan" })
    );
    await userEvent.click(screen.getByRole("radio", { name: "Map only" }));

    expect(onChange.mock.calls).toEqual([["map-below"], ["map-only"]]);
  });

  it("cannot be unset by clicking the chosen button", async () => {
    const onChange = vi.fn();
    render(<LayoutToggle value="map-only" onChange={onChange} />);

    await userEvent.click(screen.getByRole("radio", { name: "Map only" }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the name of a button as a tooltip on focus", async () => {
    render(<LayoutToggle value="side-by-side" onChange={() => {}} />);

    await userEvent.tab();

    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Plan and map side by side"
    );
  });
});

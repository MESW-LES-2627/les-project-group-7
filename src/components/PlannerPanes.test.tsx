/**
 * @vitest-environment jsdom
 */

import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import type { PlannerLayout } from "./LayoutToggle";
import { PlannerPanes } from "./PlannerPanes";

afterEach(cleanup);

function show(layout: PlannerLayout) {
  render(
    <PlannerPanes
      plan={<p>The plan</p>}
      side={<p>The map</p>}
      layout={layout}
    />
  );
}

let mounts = { plan: 0, side: 0 };

function Field({ name }: { name: "plan" | "side" }) {
  useEffect(() => {
    mounts[name]++;
  }, [name]);
  return <input aria-label={name} />;
}

// @covers US-E4-01 AC24 AC25
describe("PlannerPanes", () => {
  it.each(["side-by-side", "map-below"] as const)(
    "shows the plan and the map with a divider in %s",
    (layout) => {
      show(layout);

      expect(screen.getByText("The plan")).toBeTruthy();
      expect(screen.getByText("The map")).toBeTruthy();
      expect(screen.getAllByRole("separator")).toHaveLength(1);
    }
  );

  it.each(["side-by-side", "map-below", "plan-only", "map-only"] as const)(
    "lets each pane scroll in %s, because the panel clips its own overflow",
    (layout) => {
      show(layout);

      // The library sets overflow: hidden on the panel itself, so the scrolling box is the one inside it.
      for (const text of ["The plan", "The map"]) {
        const scroller = screen.getByText(text).parentElement;
        expect(scroller?.className).toContain("lg:overflow-y-auto");
        expect(scroller?.className).toContain("lg:h-full");
      }
    }
  );

  it("adds no space beside a pane that has the whole width", () => {
    show("plan-only");

    expect(screen.getByText("The plan").parentElement?.className).not.toMatch(
      /lg:p[rbtl]-3/
    );
  });

  it("shows only the plan, without a divider, in plan-only", () => {
    show("plan-only");

    expect(screen.getByText("The plan").closest("[inert]")).toBeNull();
    expect(screen.getByText("The map").closest("[inert]")).toBeTruthy();
    expect(screen.queryByRole("separator")).toBeNull();
  });

  it("shows only the map, without a divider, in map-only", () => {
    show("map-only");

    expect(screen.getByText("The plan").closest("[inert]")).toBeTruthy();
    expect(screen.getByText("The map").closest("[inert]")).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();
  });

  it("puts the divider upright side by side and flat when the map is below", () => {
    show("side-by-side");
    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe(
      "vertical"
    );
    cleanup();

    show("map-below");
    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe(
      "horizontal"
    );
  });

  it("keeps the divider focusable for the arrow keys", () => {
    show("side-by-side");

    expect(screen.getByRole("separator").getAttribute("tabindex")).toBe("0");
  });

  it("keeps the plan and the side mounted, with what was typed, through every layout", async () => {
    mounts = { plan: 0, side: 0 };
    const panes = (layout: PlannerLayout) => (
      <PlannerPanes
        plan={<Field name="plan" />}
        side={<Field name="side" />}
        layout={layout}
      />
    );
    const view = render(panes("side-by-side"));
    await userEvent.type(screen.getByLabelText("plan"), "stops");
    await userEvent.type(screen.getByLabelText("side"), "Louvre");

    for (const layout of [
      "map-below",
      "plan-only",
      "map-only",
      "side-by-side",
    ] as const) {
      view.rerender(panes(layout));
    }

    expect(mounts).toEqual({ plan: 1, side: 1 });
    expect((screen.getByLabelText("plan") as HTMLInputElement).value).toBe(
      "stops"
    );
    expect((screen.getByLabelText("side") as HTMLInputElement).value).toBe(
      "Louvre"
    );
  });
});

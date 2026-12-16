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

const panel = (text: string) =>
  screen.getByText(text).closest("[data-panel]") as HTMLElement;
const pane = (text: string) =>
  screen.getByText(text).parentElement as HTMLElement;
const group = () => document.querySelector("[data-panel-group]") as HTMLElement;

let mounts = { plan: 0, side: 0 };

function Field({ name }: { name: "plan" | "side" }) {
  useEffect(() => {
    mounts[name]++;
  }, [name]);
  return <input aria-label={name} />;
}

// @covers US-E4-01 AC24 AC25
describe("PlannerPanes", () => {
  it("shows the plan and the map with a divider side by side", () => {
    show("side-by-side");

    expect(screen.getByText("The plan")).toBeTruthy();
    expect(screen.getByText("The map")).toBeTruthy();
    expect(screen.getAllByRole("separator")).toHaveLength(1);
  });

  it("stacks the plan and the map, with no divider, when the map is below", () => {
    show("map-below");

    expect(screen.getByText("The plan").closest("[inert]")).toBeNull();
    expect(screen.getByText("The map").closest("[inert]")).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();
    // The panels keep their natural height, one under the other, at every width.
    expect(group().className).toMatch(/(^| )!flex-col/);
    expect(panel("The plan").className).toContain("!flex-none");
    expect(panel("The map").className).toContain("!flex-none");
  });

  it("keeps the map in view beside a long plan", () => {
    show("side-by-side");

    const side = pane("The map").className;
    expect(side).toContain("lg:sticky");
    expect(side).toContain("lg:top-4");
    expect(side).toContain("lg:self-start");
    expect(group().className).not.toMatch(/(^| )!flex-col/);
  });

  it.each(["side-by-side", "map-below", "plan-only", "map-only"] as const)(
    "gives the page the only vertical scroll in %s",
    (layout) => {
      show(layout);

      for (const el of [group(), panel("The plan"), panel("The map")]) {
        expect(el.className).not.toMatch(/overflow-y-auto|max-h-\[|h-\[80vh\]/);
      }
      for (const text of ["The plan", "The map"]) {
        expect(pane(text).className).not.toMatch(
          /overflow-y-auto|overflow-auto|max-h-\[|h-\[80vh\]|lg:h-full/
        );
      }
    }
  );

  it("gives the map a height of its own when it is alone or below the plan", () => {
    show("map-only");
    expect(pane("The map").className).toContain("lg:h-[calc(100vh-6rem)]");
    cleanup();
    show("map-below");
    expect(pane("The map").className).toContain("h-[85vh]");
  });

  it("adds no space beside a pane that has the whole width", () => {
    show("plan-only");

    expect(pane("The plan").className).not.toMatch(/lg:p[rbtl]-3/);
  });

  it("takes the hidden pane out of the layout, and keeps it mounted", () => {
    show("plan-only");
    expect(panel("The map").className).toContain("hidden");
    expect(panel("The plan").className).not.toContain("hidden");
    cleanup();

    show("map-only");
    expect(panel("The plan").className).toContain("hidden");
    expect(panel("The map").className).not.toContain("hidden");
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

  it("puts the divider upright between the two columns", () => {
    show("side-by-side");

    expect(screen.getByRole("separator").getAttribute("aria-orientation")).toBe(
      "vertical"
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

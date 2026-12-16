/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { KEY } from "./planner-pane-sizes";
import type { PlannerLayout } from "./LayoutToggle";
import { PlannerPanes } from "./PlannerPanes";

// jsdom has no layout, so the group is a stand-in that has no layout until measure() and
// reports every setLayout to onLayout, as the library does.
const group = vi.hoisted(() => ({
  layout: [] as number[],
  setLayout: vi.fn(),
  onLayout: (() => {}) as (sizes: number[]) => void,
}));

vi.mock("react-resizable-panels", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    PanelGroup: forwardRef(function PanelGroup(
      props: {
        children: React.ReactNode;
        onLayout: (sizes: number[]) => void;
      },
      ref
    ) {
      group.onLayout = props.onLayout;
      useImperativeHandle(ref, () => ({
        getLayout: () => group.layout,
        setLayout: (sizes: number[]) => {
          group.setLayout(sizes);
          group.layout = sizes;
          props.onLayout(sizes);
        },
      }));
      return <div>{props.children}</div>;
    }),
    Panel: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
    ),
    PanelResizeHandle: () => <div role="separator" />,
  };
});

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

async function measure() {
  await act(async () => {
    group.layout = [60, 40];
    group.onLayout([60, 40]);
  });
}

// What the user does with the divider.
async function drag(sizes: number[]) {
  await act(async () => {
    group.layout = sizes;
    group.onLayout(sizes);
  });
}

function panes(layout: PlannerLayout) {
  return <PlannerPanes plan={<p>plan</p>} side={<p>side</p>} layout={layout} />;
}

beforeEach(() => {
  group.layout = [];
  group.setLayout.mockClear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// @covers US-E4-01 AC24 AC25
describe("PlannerPanes: the sizes of the panes", () => {
  it("applies the saved sizes after the first measure, and does not save the default over them", async () => {
    localStorage.setItem(KEY, '{"horizontal":[30,70]}');
    render(panes("side-by-side"));
    expect(group.setLayout).not.toHaveBeenCalled();

    await measure();

    expect(group.setLayout.mock.calls).toEqual([[[30, 70]]]);
    expect(saved()).toEqual({ horizontal: [30, 70], vertical: [60, 40] });
  });

  it("collapses a pane for plan-only and map-only, and brings the saved sizes back", async () => {
    localStorage.setItem(KEY, '{"horizontal":[30,70]}');
    const view = render(panes("side-by-side"));
    await measure();
    group.setLayout.mockClear();

    view.rerender(panes("plan-only"));
    view.rerender(panes("map-only"));
    view.rerender(panes("side-by-side"));

    expect(group.setLayout.mock.calls).toEqual([
      [[100, 0]],
      [[0, 100]],
      [[30, 70]],
    ]);
  });

  it("never saves a collapsed pane, from a layout button or from the divider", async () => {
    localStorage.setItem(KEY, '{"horizontal":[30,70]}');
    const view = render(panes("side-by-side"));
    await measure();

    view.rerender(panes("plan-only"));
    expect(saved()).toEqual({ horizontal: [30, 70], vertical: [60, 40] });

    view.rerender(panes("side-by-side"));
    await drag([100, 0]);
    expect(saved()).toEqual({ horizontal: [30, 70], vertical: [60, 40] });
  });

  it("applies a layout asked for before the first measure after it", async () => {
    render(panes("plan-only"));
    expect(group.setLayout).not.toHaveBeenCalled();

    await measure();

    expect(group.setLayout.mock.calls).toEqual([[[100, 0]]]);
  });

  it("keeps the sizes of map-below apart from those of side-by-side", async () => {
    const view = render(panes("side-by-side"));
    await measure();
    await drag([20, 80]);

    view.rerender(panes("map-below"));
    expect(group.setLayout).toHaveBeenLastCalledWith([60, 40]);
    await drag([70, 30]);

    view.rerender(panes("side-by-side"));
    expect(group.setLayout).toHaveBeenLastCalledWith([20, 80]);
    view.rerender(panes("map-below"));
    expect(group.setLayout).toHaveBeenLastCalledWith([70, 30]);
    expect(saved()).toEqual({ horizontal: [20, 80], vertical: [70, 30] });
  });

  it("falls back to the default sizes when the saved ones are garbage", async () => {
    localStorage.setItem(KEY, '{"horizontal":[100,0],"vertical":"x"}');
    render(panes("map-below"));

    await measure();

    expect(group.setLayout.mock.calls).toEqual([[[60, 40]]]);
  });
});

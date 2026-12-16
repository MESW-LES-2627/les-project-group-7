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
describe("PlannerPanes: the width of the panes", () => {
  it("applies the saved width after the first measure, and does not save the default over it", async () => {
    localStorage.setItem(KEY, "[30,70]");
    render(panes("side-by-side"));
    expect(group.setLayout).not.toHaveBeenCalled();

    await measure();

    expect(group.setLayout.mock.calls).toEqual([[[30, 70]]]);
    expect(saved()).toEqual([30, 70]);
  });

  it("does not resize anything for the layouts that need no divider", async () => {
    localStorage.setItem(KEY, "[30,70]");
    const view = render(panes("side-by-side"));
    await measure();
    group.setLayout.mockClear();

    view.rerender(panes("plan-only"));
    view.rerender(panes("map-only"));
    view.rerender(panes("map-below"));
    expect(group.setLayout).not.toHaveBeenCalled();

    view.rerender(panes("side-by-side"));
    expect(group.setLayout.mock.calls).toEqual([[[30, 70]]]);
  });

  it("keeps what the divider chose, and never saves a pane dragged shut", async () => {
    const view = render(panes("side-by-side"));
    await measure();

    await drag([20, 80]);
    expect(saved()).toEqual([20, 80]);
    await drag([100, 0]);
    expect(saved()).toEqual([20, 80]);

    // A size the group reports while no divider shows is not a choice either.
    view.rerender(panes("map-below"));
    await drag([50, 50]);
    expect(saved()).toEqual([20, 80]);
  });

  it("applies the saved width when the first layout asked for was another one", async () => {
    localStorage.setItem(KEY, "[30,70]");
    const view = render(panes("map-only"));
    await measure();
    expect(group.setLayout).not.toHaveBeenCalled();

    view.rerender(panes("side-by-side"));

    expect(group.setLayout.mock.calls).toEqual([[[30, 70]]]);
  });

  it("falls back to the default width when the saved one is garbage", async () => {
    localStorage.setItem(KEY, "[100,0]");
    render(panes("side-by-side"));

    await measure();

    expect(group.setLayout.mock.calls).toEqual([[[60, 40]]]);
  });
});

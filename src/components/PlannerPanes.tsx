"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { ImperativePanelGroupHandle } from "react-resizable-panels";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import type { PlannerLayout } from "@/components/LayoutToggle";
import {
  FIRST_SPLIT,
  loadSizes,
  rememberSizes,
  storeSizes,
  type Direction,
  type SavedSizes,
} from "@/components/planner-pane-sizes";

interface PlannerPanesProps {
  plan: ReactNode;
  side: ReactNode;
  layout: PlannerLayout;
}

// Each pane scrolls on its own. Below lg the group is a plain column and the panes keep their natural height.
const PANE = "min-w-0 overflow-auto max-lg:!flex-none max-lg:!overflow-visible";

/**
 * The plan and the side panel with a draggable divider; the layout says which of the two show and how.
 * One tree for every layout: a layout change only moves the sizes, so neither pane is ever remounted
 * (the map, the search text and the open stop card stay as they are). A hidden pane is collapsed and inert.
 */
export function PlannerPanes({ plan, side, layout }: PlannerPanesProps) {
  const direction: Direction =
    layout === "map-below" ? "vertical" : "horizontal";
  const split = layout === "side-by-side" || layout === "map-below";

  const group = useRef<ImperativePanelGroupHandle>(null);
  // The sizes of each split, kept per direction; the first render uses the default so server and client agree.
  const sizes = useRef<SavedSizes | null>(null);
  const splitNow = useRef(split);
  const directionNow = useRef(direction);
  splitNow.current = split;
  directionNow.current = direction;

  // The group has no layout until its first measure, so a change waits for the next onLayout.
  const pending = useRef(true);
  const layoutNow = useRef(layout);
  layoutNow.current = layout;

  function apply() {
    const current = group.current;
    if (!current || current.getLayout().length !== 2) return;
    pending.current = false;
    sizes.current ??= loadSizes();
    if (layoutNow.current === "plan-only") current.setLayout([100, 0]);
    else if (layoutNow.current === "map-only") current.setLayout([0, 100]);
    else current.setLayout(sizes.current[directionNow.current]);
  }

  useEffect(() => {
    pending.current = true;
    apply();
  }, [layout, direction]);

  function remember(layoutSizes: number[]) {
    if (pending.current) {
      // Not a size the user chose: do not save it over theirs.
      queueMicrotask(apply);
      return;
    }
    // A pane dragged shut is not a size to come back to.
    const next = splitNow.current
      ? rememberSizes(
          sizes.current ?? loadSizes(),
          directionNow.current,
          layoutSizes
        )
      : null;
    if (!next) return;
    sizes.current = next;
    storeSizes(next);
  }

  // The panel sets overflow: hidden inline, so the scrolling is done by the box inside it.
  const SCROLL = "lg:h-full lg:overflow-y-auto";
  const padding = !split
    ? SCROLL
    : `${SCROLL} ${direction === "vertical" ? "lg:pb-3" : "lg:pr-3"}`;
  const sidePadding = !split
    ? SCROLL
    : `${SCROLL} ${direction === "vertical" ? "lg:pt-3" : "lg:pl-3"}`;

  return (
    <ResizablePanelGroup
      ref={group}
      direction={direction}
      onLayout={remember}
      className="gap-6 max-lg:!flex-col lg:h-[80vh] lg:min-h-[32rem] lg:gap-0"
    >
      <ResizablePanel
        id="plan"
        order={1}
        defaultSize={FIRST_SPLIT[0]}
        minSize={25}
        collapsible
        collapsedSize={0}
        className={PANE}
      >
        <div className={padding} inert={layout === "map-only"}>
          {plan}
        </div>
      </ResizablePanel>
      {split && (
        <ResizableHandle
          aria-label="Resize the plan and the map"
          // The line between side-by-side panes is vertical; the library sets only the role.
          aria-orientation={
            direction === "vertical" ? "horizontal" : "vertical"
          }
          className="max-lg:hidden"
        />
      )}
      <ResizablePanel
        id="side"
        order={2}
        defaultSize={FIRST_SPLIT[1]}
        minSize={20}
        collapsible
        collapsedSize={0}
        className={PANE}
      >
        <div className={sidePadding} inert={layout === "plan-only"}>
          {side}
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

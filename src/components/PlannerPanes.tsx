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
  isSplit,
  loadSizes,
  storeSizes,
} from "@/components/planner-pane-sizes";

interface PlannerPanesProps {
  plan: ReactNode;
  side: ReactNode;
  layout: PlannerLayout;
}

// The page scrolls, never a pane. The library sets overflow: hidden inline on the group and the panels
// (the sticky map would stay inside them), and a flex-basis in percent: both are overridden here.
// Below lg, and in map-below at every width, the panes are a plain column at their natural height.
const PANE = "min-w-0 !overflow-visible max-lg:!flex-none";

/**
 * The plan and the side panel (the add-a-place form and the map); the layout says which of the two show and how.
 * Only the width of the two columns is resized, with a divider. One tree for every layout, so neither pane is
 * ever remounted (the map, the search text and the open stop card stay as they are); the hidden pane is
 * display: none and inert.
 */
export function PlannerPanes({ plan, side, layout }: PlannerPanesProps) {
  const sideBySide = layout === "side-by-side";
  const stacked = layout === "map-below";

  const group = useRef<ImperativePanelGroupHandle>(null);
  // The saved width, read after the first render so the server and the client agree on the first one.
  const width = useRef<ReturnType<typeof loadSizes> | null>(null);
  const sideBySideNow = useRef(sideBySide);
  sideBySideNow.current = sideBySide;

  // The group has no layout until its first measure, so a change waits for the next onLayout.
  const pending = useRef(true);

  function apply() {
    const current = group.current;
    if (!current || current.getLayout().length !== 2) return;
    pending.current = false;
    width.current ??= loadSizes();
    if (sideBySideNow.current) current.setLayout(width.current);
  }

  useEffect(() => {
    pending.current = true;
    apply();
  }, [layout]);

  function remember(sizes: number[]) {
    if (pending.current) {
      // Not a width the user chose: do not save it over theirs.
      queueMicrotask(apply);
      return;
    }
    // Only a divider that shows sets a width, and a pane dragged shut is not one to come back to.
    if (!sideBySideNow.current || !isSplit(sizes)) return;
    width.current = sizes;
    storeSizes(sizes);
  }

  const sidePosition = sideBySide
    ? "lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:self-start lg:pl-3"
    : stacked
      ? "h-[85vh] min-h-[32rem]"
      : "lg:h-[calc(100vh-6rem)] lg:min-h-[32rem]";

  return (
    <ResizablePanelGroup
      ref={group}
      direction="horizontal"
      onLayout={remember}
      className={`gap-6 !overflow-visible max-lg:!flex-col lg:gap-0 ${stacked ? "!flex-col lg:gap-6" : ""}`}
    >
      <ResizablePanel
        id="plan"
        order={1}
        defaultSize={FIRST_SPLIT[0]}
        minSize={25}
        className={`${PANE} ${stacked ? "!flex-none" : ""} ${layout === "map-only" ? "hidden" : ""}`}
      >
        <div
          className={sideBySide ? "lg:pr-3" : ""}
          inert={layout === "map-only"}
        >
          {plan}
        </div>
      </ResizablePanel>
      {sideBySide && (
        <ResizableHandle
          aria-label="Resize the plan and the map"
          // The library sets only the role.
          aria-orientation="vertical"
          className="max-lg:hidden"
        />
      )}
      <ResizablePanel
        id="side"
        order={2}
        defaultSize={FIRST_SPLIT[1]}
        minSize={20}
        className={`${PANE} ${stacked ? "!flex-none" : ""} ${layout === "plan-only" ? "hidden" : ""}`}
      >
        <div className={sidePosition} inert={layout === "plan-only"}>
          {side}
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

"use client";

import { Columns2, PanelLeft, PanelRight, Rows2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type PlannerLayout =
  "side-by-side" | "map-below" | "plan-only" | "map-only";

const OPTIONS: { layout: PlannerLayout; label: string; Icon: LucideIcon }[] = [
  {
    layout: "side-by-side",
    label: "Plan and map side by side",
    Icon: Columns2,
  },
  { layout: "map-below", label: "Map below the plan", Icon: Rows2 },
  { layout: "plan-only", label: "Plan only", Icon: PanelLeft },
  { layout: "map-only", label: "Map only", Icon: PanelRight },
];

interface LayoutToggleProps {
  value: PlannerLayout;
  onChange(layout: PlannerLayout): void;
}

/** Four buttons, as in VS Code, to choose what the planner shows: the plan, the map or both. */
export function LayoutToggle({ value, onChange }: LayoutToggleProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label="Layout of the planner"
        value={value}
        // Radix reports "" when the pressed button is clicked again: a layout is always chosen.
        onValueChange={(next) => next && onChange(next as PlannerLayout)}
        className="gap-0 max-lg:hidden"
      >
        {OPTIONS.map(({ layout, label, Icon }) => (
          <Tooltip key={layout}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={layout}
                aria-label={label}
                className="rounded-none first:rounded-l-lg last:rounded-r-lg"
              >
                <Icon aria-hidden />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
    </TooltipProvider>
  );
}

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { PlannerLayout } from "@/components/LayoutToggle";

const KEY = "planner-layout";
const LAYOUTS: PlannerLayout[] = [
  "side-by-side",
  "map-below",
  "plan-only",
  "map-only",
];
const DESKTOP = "(min-width: 1024px)";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia?.(DESKTOP);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** The layout of the planner, kept in localStorage. Below lg the panes are stacked, whatever was chosen. */
export function usePlannerLayout() {
  // The first render is the default, so the server and the client agree; the saved choice comes after.
  const [chosen, setChosen] = useState<PlannerLayout>("side-by-side");
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia?.(DESKTOP).matches ?? true,
    () => true
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) as PlannerLayout | null;
      if (saved && LAYOUTS.includes(saved)) setChosen(saved);
    } catch {
      // Storage can be blocked: the layout then lasts until the page closes.
    }
  }, []);

  const choose = useCallback((layout: PlannerLayout) => {
    setChosen(layout);
    try {
      localStorage.setItem(KEY, layout);
    } catch {
      // See above.
    }
  }, []);

  return { layout: desktop ? chosen : "side-by-side", choose };
}

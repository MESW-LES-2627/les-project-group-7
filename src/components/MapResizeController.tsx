"use client";

import { useEffect } from "react";
import { useMap } from "react-leaflet";

/**
 * Tells Leaflet to measure its box again whenever the box changes size (a layout button, the divider of
 * the planner). Leaflet keeps the size it read first, so without this the tiles stay grey or misplaced.
 * `pan` stays on (with no animation), so the centre of the map stays where it was. Many sizes in a drag
 * count as one call per frame, and a box of 0 width or height (a closed pane) is skipped.
 */
export default function MapResizeController() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (container.clientWidth === 0 || container.clientHeight === 0) return;
        map.invalidateSize({ animate: false, pan: true });
      });
    });
    observer.observe(container);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [map]);

  return null;
}

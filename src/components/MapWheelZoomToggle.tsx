"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import { MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The wheel does not zoom the map until this button is pressed, so a page that scrolls over the map does not
 * make the map jump. Off at every load. It changes the map in place; the map is not mounted again.
 */
export default function MapWheelZoomToggle() {
  const map = useMap();
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The button sits on the map: a double click or a wheel turn over it is not for the map. Leaflet drags the
  // map from its pane, not from a control, and the click is left alone (React hears it at the root).
  useEffect(() => {
    if (!box.current) return;
    L.DomEvent.on(box.current, "dblclick", L.DomEvent.stopPropagation);
    L.DomEvent.disableScrollPropagation(box.current);
  }, []);

  return (
    <div ref={box} className="absolute bottom-6 left-2 z-[1000]">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-pressed={on}
        aria-label="Zoom with the mouse wheel"
        onClick={() => {
          if (on) map.scrollWheelZoom.disable();
          else map.scrollWheelZoom.enable();
          setOn(!on);
        }}
        className={on ? "border-indigo-500 text-indigo-700" : ""}
      >
        <MousePointerClick aria-hidden />
        {on ? "Wheel zoom on" : "Wheel zoom off"}
      </Button>
    </div>
  );
}

/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const leaflet = vi.hoisted(() => ({
  map: { flyTo: vi.fn(), getZoom: vi.fn() },
  marker: {} as Record<string, unknown>,
}));

vi.mock("react-leaflet", () => ({
  useMap: () => leaflet.map,
  Marker: (props: Record<string, unknown>) => {
    leaflet.marker = props;
    return null;
  },
}));

import MapClusterMarker, { getClusterIcon } from "./MapClusterMarker";

afterEach(() => {
  cleanup();
  leaflet.map.flyTo.mockReset();
});

const cluster = {
  id: "c1",
  latitude: 41.15,
  longitude: -8.61,
  count: 12,
  places: [],
};

describe("getClusterIcon", () => {
  const html = (count: number) => getClusterIcon(count).options.html as string;

  it("grows and darkens with the number of places", () => {
    expect(html(3)).toContain("width: 32px");
    expect(html(3)).toContain("#6366f1");
    expect(html(12)).toContain("width: 38px");
    expect(html(12)).toContain("#4f46e5");
    expect(html(80)).toContain("width: 44px");
    expect(html(80)).toContain("#3730a3");
  });

  it("shows the number and keeps one icon for each number", () => {
    expect(html(7)).toContain("7");
    expect(getClusterIcon(7)).toBe(getClusterIcon(7));
    expect(getClusterIcon(7)).not.toBe(getClusterIcon(8));
  });
});

describe("MapClusterMarker", () => {
  it("sits at the middle of the cluster and says how many places it holds", () => {
    render(<MapClusterMarker cluster={cluster} />);

    expect(leaflet.marker.position).toEqual([41.15, -8.61]);
    expect(leaflet.marker.title).toBe("12 places, zoom in");
    expect(leaflet.marker.icon).toBe(getClusterIcon(12));
  });

  it("zooms in by two levels on its position when clicked", () => {
    leaflet.map.getZoom.mockReturnValue(11);
    render(<MapClusterMarker cluster={cluster} />);

    (leaflet.marker.eventHandlers as { click: () => void }).click();

    expect(leaflet.map.flyTo).toHaveBeenCalledWith([41.15, -8.61], 13, {
      duration: 0.5,
    });
  });

  it("never zooms past level 17", () => {
    leaflet.map.getZoom.mockReturnValue(16);
    render(<MapClusterMarker cluster={cluster} />);

    (leaflet.marker.eventHandlers as { click: () => void }).click();

    expect(leaflet.map.flyTo.mock.calls[0][1]).toBe(17);
  });
});

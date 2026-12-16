/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";

const leaflet = vi.hoisted(() => ({
  container: {} as Record<string, unknown>,
  marker: {} as Record<string, unknown>,
  tile: {} as Record<string, unknown>,
}));

vi.mock("react-leaflet", () => ({
  MapContainer: (props: { children: ReactNode }) => {
    leaflet.container = props;
    return <div>{props.children}</div>;
  },
  TileLayer: (props: Record<string, unknown>) => {
    leaflet.tile = props;
    return null;
  },
  Marker: (props: Record<string, unknown>) => {
    leaflet.marker = props;
    return null;
  },
}));

import PlaceMapInner from "./PlaceMapInner";
import { getCategoryIcon } from "./map-pins";

afterEach(cleanup);

it("opens on the street of the place, with the pin of its type at the centre", () => {
  render(
    <PlaceMapInner latitude={41.15} longitude={-8.61} category="MUSEUM" />
  );

  expect(leaflet.container.center).toEqual([41.15, -8.61]);
  expect(leaflet.container.zoom).toBe(16);
  expect(leaflet.marker.position).toEqual([41.15, -8.61]);
  expect(leaflet.marker.icon).toBe(getCategoryIcon("MUSEUM"));
});

it("zooms between the whole city and the street but does not move, and leaves the wheel to the page", () => {
  render(<PlaceMapInner latitude={41} longitude={-8} category="CAFE" />);

  const map = leaflet.container;
  expect([map.minZoom, map.maxZoom]).toEqual([12, 18]);
  expect(map.dragging).toBe(false);
  expect(map.scrollWheelZoom).toBe(false);
  expect(map.keyboardPanDelta).toBe(0);
  expect([map.doubleClickZoom, map.touchZoom]).toEqual(["center", "center"]);
});

it("makes the pin a picture: not clickable and not a tab stop", () => {
  render(<PlaceMapInner latitude={41} longitude={-8} category="CAFE" />);

  expect(leaflet.marker.interactive).toBe(false);
  expect(leaflet.marker.keyboard).toBe(false);
});

it("credits OpenStreetMap on the tiles", () => {
  render(<PlaceMapInner latitude={41} longitude={-8} category="CAFE" />);

  expect(String(leaflet.tile.attribution)).toContain("OpenStreetMap");
  expect(String(leaflet.tile.url)).toContain("tile.openstreetmap.org");
});

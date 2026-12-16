/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

const fakeMap = vi.hoisted(() => ({
  getBounds: () => ({
    getSouth: () => 40,
    getWest: () => -9,
    getNorth: () => 42,
    getEast: () => -8,
  }),
  getZoom: () => 15,
  getCenter: () => ({ lat: 41, lng: -8.6 }),
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  TileLayer: () => null,
  Popup: () => null,
  Marker: ({
    icon,
    title,
  }: {
    icon: { options: { html: string } };
    title: string;
  }) => <span data-testid={`pin-${title}`} data-html={icon.options.html} />,
  useMap: () => fakeMap,
  useMapEvents: () => fakeMap,
}));
vi.mock("./MapResizeController", () => ({ default: () => null }));
vi.mock("./SavePlaceButtons", () => ({ default: () => null }));

import MapComponent, { type MapPlace } from "./MapComponent";

const place = (id: string, number?: number): MapPlace => ({
  id,
  name: id,
  category: "MUSEUM",
  priceLevel: null,
  rating: null,
  latitude: id === "B" ? 41.3 : 41,
  longitude: -8.6,
  number,
});

afterEach(cleanup);

// @covers US-E4-01 AC27
it("shows the number of a stop of the selected day on its pin, and the plain pin on the others", async () => {
  render(<MapComponent places={[place("A", 2), place("B")]} zoom={15} />);

  expect((await screen.findByTestId("pin-A")).dataset.html).toContain(">2<");
  expect(screen.getByTestId("pin-B").dataset.html).not.toMatch(/>\d+</);
});

/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  scrollWheelZoom: { enable: vi.fn(), disable: vi.fn() },
}));

const container = vi.hoisted(() => ({
  props: {} as Record<string, unknown>,
  mounts: 0,
}));

vi.mock("react-leaflet", async () => {
  const { useEffect } = await import("react");
  return {
    MapContainer: (props: { children: ReactNode }) => {
      container.props = props;
      useEffect(() => {
        container.mounts++;
      }, []);
      return <div>{props.children}</div>;
    },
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
  };
});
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

it("does not zoom with the mouse wheel until the button says so, and never remounts the map for it", async () => {
  container.mounts = 0;
  render(<MapComponent places={[]} zoom={15} />);
  await screen.findByRole("button", { name: "Zoom with the mouse wheel" });
  expect(container.props.scrollWheelZoom).toBe(false);

  fireEvent.click(
    screen.getByRole("button", { name: "Zoom with the mouse wheel" })
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Zoom with the mouse wheel" })
  );

  expect(fakeMap.scrollWheelZoom.enable).toHaveBeenCalledTimes(1);
  expect(fakeMap.scrollWheelZoom.disable).toHaveBeenCalledTimes(1);
  expect(container.mounts).toBe(1);
});

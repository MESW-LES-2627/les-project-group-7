/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode, Ref } from "react";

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
  flyTo: vi.fn(),
  flyToBounds: vi.fn(),
  closePopup: vi.fn(),
  once: vi.fn(),
  off: vi.fn(),
}));

const container = vi.hoisted(() => ({
  props: {} as Record<string, unknown>,
  mounts: 0,
  handlers: {} as Record<string, () => void>,
  openPopup: vi.fn(),
}));

vi.mock("react-leaflet", async () => {
  const { useEffect, useImperativeHandle } = await import("react");
  return {
    MapContainer: (props: { children: ReactNode }) => {
      container.props = props;
      useEffect(() => {
        container.mounts++;
      }, []);
      return <div>{props.children}</div>;
    },
    TileLayer: () => null,
    Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Marker: ({
      icon,
      title,
      children,
      ref,
    }: {
      icon: { options: { html: string } };
      title: string;
      children?: ReactNode;
      ref?: Ref<unknown>;
    }) => {
      useImperativeHandle(ref, () => ({
        openPopup: () => container.openPopup(title),
      }));
      return (
        <section aria-label={title}>
          <span data-testid={`pin-${title}`} data-html={icon.options.html} />
          {children}
        </section>
      );
    },
    useMap: () => fakeMap,
    useMapEvents: (handlers: Record<string, () => void>) => {
      container.handlers = handlers;
      return fakeMap;
    },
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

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

// @covers US-E4-01
describe("MapComponent: what the page is told and asked", () => {
  it("tells the page the area and the centre of the map when it stops moving", async () => {
    const onMapMove = vi.fn();
    const onViewChange = vi.fn();
    render(
      <MapComponent
        places={[]}
        zoom={15}
        onMapMove={onMapMove}
        onViewChange={onViewChange}
      />
    );
    await screen.findByRole("button", { name: "Zoom with the mouse wheel" });

    act(() => container.handlers.moveend());

    expect(onMapMove).toHaveBeenCalledWith({
      south: 40,
      west: -9,
      north: 42,
      east: -8,
    });
    expect(onViewChange).toHaveBeenCalledWith([41, -8.6], 15);
  });

  it("flies to a place, to a city and to all the points it is given", async () => {
    const { rerender } = render(<MapComponent places={[]} zoom={15} />);
    await screen.findByRole("button", { name: "Zoom with the mouse wheel" });
    expect(fakeMap.flyTo).not.toHaveBeenCalled();

    rerender(
      <MapComponent
        places={[]}
        zoom={15}
        selectedCenter={[41.1, -8.6]}
        fitPoints={[
          [41, -8],
          [48, 2],
        ]}
      />
    );

    expect(fakeMap.flyTo).toHaveBeenCalledWith(
      [41.1, -8.6],
      expect.any(Number),
      {
        duration: 0.8,
      }
    );
    expect(fakeMap.flyToBounds).toHaveBeenCalledWith(
      [
        [41, -8],
        [48, 2],
      ],
      { padding: [40, 40], duration: 0.8 }
    );
  });

  it("does not fly to an empty list of points", async () => {
    render(<MapComponent places={[]} zoom={15} fitPoints={[]} />);
    await screen.findByRole("button", { name: "Zoom with the mouse wheel" });

    expect(fakeMap.flyToBounds).not.toHaveBeenCalled();
  });
});

describe("MapComponent: the popup of a pin", () => {
  const popup = async (name: string) => {
    const pin = await screen.findByRole("region", { name });
    return within(pin);
  };

  it("offers the details of a place of the catalog, and says which place was asked for", async () => {
    const onSelectPlace = vi.fn();
    render(
      <MapComponent
        places={[{ ...place("A"), rating: 4.26 }]}
        zoom={15}
        onSelectPlace={onSelectPlace}
      />
    );

    const pin = await popup("A");
    expect(pin.getByText("4.3")).toBeTruthy();
    expect(pin.queryByText("OSM Discovered")).toBeNull();
    fireEvent.click(
      pin.getByRole("button", { name: "See details and reviews" })
    );

    expect(onSelectPlace).toHaveBeenCalledWith("A");
  });

  it("marks a place found on OpenStreetMap and invites the first review", async () => {
    render(
      <MapComponent
        places={[{ ...place("A"), isDiscovered: true }]}
        zoom={15}
        onSelectPlace={() => {}}
      />
    );

    const pin = await popup("A");
    expect(pin.getByText("OSM Discovered")).toBeTruthy();
    expect(pin.getByRole("button", { name: "Be first to rate" })).toBeTruthy();
  });

  it("shows the ticket price instead of the price level, and the level when there is no ticket price (US-S11-01)", async () => {
    render(
      <MapComponent
        places={[{ ...place("A"), priceLevel: "€€", osmCharge: "8 EUR" }]}
        zoom={15}
        onSelectPlace={() => {}}
      />
    );

    const pin = await popup("A");
    expect(pin.getByText("Ticket price: 8 EUR")).toBeTruthy();
    expect(pin.queryByText("€€")).toBeNull();
  });

  it("keeps the price level when the place has no readable ticket price (US-S11-01)", async () => {
    render(
      <MapComponent
        places={[{ ...place("A"), priceLevel: "€€", osmCharge: "yes" }]}
        zoom={15}
        onSelectPlace={() => {}}
      />
    );

    const pin = await popup("A");
    expect(pin.getByText("€€")).toBeTruthy();
    expect(pin.queryByText(/Ticket price/)).toBeNull();
  });

  it("shows the action of the page, as given, and a pin without a rating shows a dash", async () => {
    const onAdd = vi.fn();
    render(
      <MapComponent
        places={[place("A")]}
        zoom={15}
        addAction={{ label: "Add to day 2", onAdd }}
      />
    );

    const pin = await popup("A");
    expect(pin.getByText("—")).toBeTruthy();
    fireEvent.click(pin.getByRole("button", { name: "Add to day 2" }));

    expect(onAdd).toHaveBeenCalledWith("A");
  });

  it("disables the action when the page is not ready for it", async () => {
    render(
      <MapComponent
        places={[place("A")]}
        zoom={15}
        addAction={{ label: "Add to day 2", disabled: true, onAdd: vi.fn() }}
      />
    );

    const pin = await popup("A");

    expect(
      (pin.getByRole("button", { name: "Add to day 2" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });
});

describe("MapComponent: opening a pin the page asked for", () => {
  it("closes the open popup, waits for the map to stop, then opens that pin and no other", async () => {
    render(
      <MapComponent
        places={[place("A"), place("B")]}
        zoom={15}
        openPin={{ placeId: "A", at: Date.now() }}
      />
    );
    await screen.findByTestId("pin-A");

    expect(fakeMap.closePopup).toHaveBeenCalled();
    expect(container.openPopup).not.toHaveBeenCalled();
    const [event, ready] = fakeMap.once.mock.calls[0];
    expect(event).toBe("moveend");
    act(() => ready());

    expect(container.openPopup).toHaveBeenCalledTimes(1);
    expect(container.openPopup).toHaveBeenCalledWith("A");
  });

  it("opens it after a second when the map does not move, and not twice", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      render(
        <MapComponent
          places={[place("A")]}
          zoom={15}
          openPin={{ placeId: "A", at: Date.now() }}
        />
      );
      await act(async () => {});
      expect(container.openPopup).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      act(() => fakeMap.once.mock.calls[0][1]());

      expect(container.openPopup).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

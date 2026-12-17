/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const container = document.createElement("div");
const map = vi.hoisted(() => ({
  invalidateSize: vi.fn(),
  getContainer: vi.fn(),
}));
vi.mock("react-leaflet", () => ({ useMap: () => map }));

import MapResizeController from "./MapResizeController";

let callback: ResizeObserverCallback;
const observe = vi.fn();
const disconnect = vi.fn();

function resizeTo(width: number, height: number) {
  Object.defineProperty(container, "clientWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(container, "clientHeight", {
    value: height,
    configurable: true,
  });
  callback([], {} as ResizeObserver);
}

beforeEach(() => {
  vi.useFakeTimers();
  map.getContainer.mockReturnValue(container);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe = observe;
      disconnect = disconnect;
    }
  );
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
    setTimeout(() => fn(0), 16)
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("watches the container of the map and tells Leaflet its new size, keeping the centre", () => {
  render(<MapResizeController />);
  expect(observe).toHaveBeenCalledWith(container);

  resizeTo(600, 400);
  vi.advanceTimersByTime(20);

  expect(map.invalidateSize).toHaveBeenCalledTimes(1);
  expect(map.invalidateSize).toHaveBeenCalledWith({
    animate: false,
    pan: true,
  });
});

it("asks once for the many sizes of a drag of the divider", () => {
  render(<MapResizeController />);

  resizeTo(500, 400);
  resizeTo(520, 400);
  resizeTo(540, 400);
  vi.advanceTimersByTime(20);

  expect(map.invalidateSize).toHaveBeenCalledTimes(1);
});

it("does nothing while the pane is closed to 0 by 0, and again when it opens", () => {
  render(<MapResizeController />);

  resizeTo(0, 0);
  vi.advanceTimersByTime(20);
  expect(map.invalidateSize).not.toHaveBeenCalled();

  resizeTo(0, 300);
  vi.advanceTimersByTime(20);
  expect(map.invalidateSize).not.toHaveBeenCalled();

  resizeTo(640, 300);
  vi.advanceTimersByTime(20);
  expect(map.invalidateSize).toHaveBeenCalledTimes(1);
});

it("stops watching, and drops a pending call, when the map goes away", () => {
  const { unmount } = render(<MapResizeController />);

  resizeTo(600, 400);
  unmount();
  vi.advanceTimersByTime(20);

  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(map.invalidateSize).not.toHaveBeenCalled();
});

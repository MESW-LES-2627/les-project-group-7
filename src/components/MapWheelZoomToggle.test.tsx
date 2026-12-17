/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const map = vi.hoisted(() => ({
  scrollWheelZoom: { enable: vi.fn(), disable: vi.fn() },
}));
vi.mock("react-leaflet", () => ({ useMap: () => map }));

import MapWheelZoomToggle from "./MapWheelZoomToggle";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const button = () =>
  screen.getByRole("button", { name: "Zoom with the mouse wheel" });

it("starts with the wheel zoom off, and does not touch the map", () => {
  render(<MapWheelZoomToggle />);

  expect(button().getAttribute("aria-pressed")).toBe("false");
  expect(button().textContent).toBe("Wheel zoom off");
  expect(map.scrollWheelZoom.enable).not.toHaveBeenCalled();
  expect(map.scrollWheelZoom.disable).not.toHaveBeenCalled();
});

// fireEvent: user-event loses the second click on a node that stops the dblclick of the map.
it("turns the wheel zoom on and off, and says which", () => {
  render(<MapWheelZoomToggle />);

  fireEvent.click(button());
  expect(map.scrollWheelZoom.enable).toHaveBeenCalledTimes(1);
  expect(button().getAttribute("aria-pressed")).toBe("true");
  expect(button().textContent).toBe("Wheel zoom on");

  fireEvent.click(button());
  expect(map.scrollWheelZoom.disable).toHaveBeenCalledTimes(1);
  expect(button().getAttribute("aria-pressed")).toBe("false");
});

it("works from the keyboard", async () => {
  render(<MapWheelZoomToggle />);

  await userEvent.tab();
  await userEvent.keyboard("{Enter}");

  expect(map.scrollWheelZoom.enable).toHaveBeenCalledTimes(1);
});

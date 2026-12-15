import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** Opens the popover of a stop (a stop is a block of the timetable, its controls are in its popover). */
export async function openStop(placeName: string) {
  const block = screen.getByRole("button", {
    name: new RegExp(`^${placeName}(,|$)`),
  });
  if (block.getAttribute("aria-expanded") !== "true")
    await userEvent.click(block);
}

const GRID_TOP = 100;
const COLUMN_WIDTH = 200;

/**
 * jsdom has no layout, so a drag measures nothing. This gives the columns and the blocks of the
 * timetable the places they would have (column i starts at 200 * i, the grids start at 100 px, a
 * block is where its wrapper says), and lets the overlay of a dragged block report its size. Returns the function that puts jsdom back.
 */
export function fakeTimetableLayout(dayIds: string[]): () => void {
  const original = Element.prototype.getBoundingClientRect;
  const observer = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(private callback: (entries: unknown[]) => void) {}
    observe(target: Element) {
      this.callback([{ target }]);
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;

  const rect = (left: number, top: number, width: number, height: number) =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;

  Element.prototype.getBoundingClientRect = function (this: Element) {
    const el = this as HTMLElement;
    const px = (node: HTMLElement, name: string) =>
      parseFloat(node.style.getPropertyValue(name));

    // the overlay of the dragged block, and its content, stand where the block was
    const fixed = [el, el.parentElement].find(
      (node) => node?.style.position === "fixed"
    );
    if (fixed) {
      return rect(
        px(fixed, "left"),
        px(fixed, "top"),
        px(fixed, "width"),
        px(fixed, "height")
      );
    }

    const day = el.closest<HTMLElement>("[data-day]");
    const grid = day?.querySelector<HTMLElement>("[data-grid]");
    const left = dayIds.indexOf(day?.dataset.day ?? "") * COLUMN_WIDTH;
    if (el.dataset.grid) {
      return rect(left, GRID_TOP, COLUMN_WIDTH, px(el, "height"));
    }
    if (!grid) return rect(0, 0, 0, 0);

    const bottom = GRID_TOP + px(grid, "height");
    if (el.dataset.without) return rect(left, bottom, COLUMN_WIDTH, 60);
    const wrapper = el.parentElement;
    if (el.dataset.stopId && wrapper && grid.contains(wrapper)) {
      return rect(
        left,
        GRID_TOP + px(wrapper, "top"),
        COLUMN_WIDTH,
        px(wrapper, "height")
      );
    }
    // a stop under the grid, in Without a time
    if (el.dataset.stopId) return rect(left, bottom + 20, COLUMN_WIDTH, 30);
    return rect(0, 0, 0, 0);
  };

  return () => {
    globalThis.ResizeObserver = observer;
    Element.prototype.getBoundingClientRect = original;
  };
}

// jsdom lacks what Radix reads when a dropdown or a popover opens.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom puts every box at 0,0, so the divider of the planner panes would catch every pointer press
// (and with it the focus of any field). Keep it where no test clicks.
const boxOf = Element.prototype.getBoundingClientRect;
Element.prototype.getBoundingClientRect = function () {
  return this.hasAttribute("data-resize-handle")
    ? ({
        x: -9999,
        y: -9999,
        left: -9999,
        top: -9999,
        right: -9998,
        bottom: -9998,
        width: 1,
        height: 1,
      } as DOMRect)
    : boxOf.call(this);
};

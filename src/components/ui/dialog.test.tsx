/**
 * @vitest-environment jsdom
 */

import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog, DialogContent, DialogTitle } from "./dialog";

afterEach(cleanup);

function Open() {
  return (
    <>
      <button>Behind</button>
      <Dialog open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <button>First</button>
          <button>Last</button>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe("Dialog focus trap", () => {
  it("Tab from the last control goes to the first", async () => {
    render(<Open />);
    screen.getByRole("button", { name: "Last" }).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "First" })
    );
  });

  it("with a dialog opened over another, only the top one reacts to Tab and Escape", async () => {
    const outerClosed = vi.fn();
    const innerClosed = vi.fn();
    function Stacked() {
      const [inner, setInner] = useState(false);
      return (
        <Dialog open onOpenChange={outerClosed}>
          <DialogContent>
            <button onClick={() => setInner(true)}>Open inner</button>
            <Dialog open={inner} onOpenChange={innerClosed}>
              <DialogContent>
                <button>Inner first</button>
                <button>Inner last</button>
              </DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      );
    }
    render(<Stacked />);
    await userEvent.click(screen.getByRole("button", { name: "Open inner" }));

    screen.getByRole("button", { name: "Inner first" }).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Inner last" })
    );

    await userEvent.keyboard("{Escape}");
    expect(innerClosed).toHaveBeenCalledWith(false);
    expect(outerClosed).not.toHaveBeenCalled();
  });

  it("a parent that re-renders (a new onOpenChange each time) does not move its dialog above the one over it", async () => {
    const outerClosed = vi.fn();
    const innerClosed = vi.fn();
    function Stacked() {
      const [renders, setRenders] = useState(0);
      const [inner, setInner] = useState(false);
      return (
        <Dialog open onOpenChange={(open) => outerClosed(open, renders)}>
          <DialogContent>
            <button onClick={() => setRenders((n) => n + 1)}>Re-render</button>
            <button onClick={() => setInner(true)}>Open inner</button>
            <Dialog open={inner} onOpenChange={innerClosed}>
              <DialogContent>
                <button>Inner</button>
              </DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      );
    }
    render(<Stacked />);

    await userEvent.click(screen.getByRole("button", { name: "Open inner" }));
    await userEvent.click(screen.getByRole("button", { name: "Re-render" }));
    await userEvent.keyboard("{Escape}");

    expect(innerClosed).toHaveBeenCalledWith(false);
    expect(outerClosed).not.toHaveBeenCalled();
  });

  it("is named by its title, so a screen reader says what the dialog is", () => {
    render(<Open />);

    expect(screen.getByRole("dialog", { name: "Title" })).toBeTruthy();
  });

  it("two dialogs open at once each keep their own name", async () => {
    render(
      <>
        <Dialog open>
          <DialogContent>
            <DialogTitle>First</DialogTitle>
          </DialogContent>
        </Dialog>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Second</DialogTitle>
          </DialogContent>
        </Dialog>
      </>
    );

    expect(screen.getByRole("dialog", { name: "First" })).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Second" })).toBeTruthy();
  });

  it("has no name of its own when it has no title (no pointer to nothing)", () => {
    render(
      <Dialog open>
        <DialogContent>
          <button>Only</button>
        </DialogContent>
      </Dialog>
    );

    expect(
      screen.getByRole("dialog").getAttribute("aria-labelledby")
    ).toBeNull();
  });

  it("Shift+Tab from the first control goes to the last", async () => {
    render(<Open />);
    screen.getByRole("button", { name: "First" }).focus();
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Last" })
    );
  });
});

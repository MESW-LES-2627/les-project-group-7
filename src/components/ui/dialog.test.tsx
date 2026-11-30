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

  it("Shift+Tab from the first control goes to the last", async () => {
    render(<Open />);
    screen.getByRole("button", { name: "First" }).focus();
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Last" })
    );
  });
});

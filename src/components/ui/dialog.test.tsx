/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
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

  it("Shift+Tab from the first control goes to the last", async () => {
    render(<Open />);
    screen.getByRole("button", { name: "First" }).focus();
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Last" })
    );
  });
});

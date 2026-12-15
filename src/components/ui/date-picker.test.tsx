/**
 * @vitest-environment jsdom
 */

import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import { DatePicker } from "./date-picker";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

afterEach(cleanup);

function Field({
  initial = "",
  onChange = () => {},
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <form data-testid="form">
      <label id="d-label" htmlFor="d">
        Start date
      </label>
      <DatePicker
        id="d"
        name="startDate"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </form>
  );
}

describe("DatePicker", () => {
  it("shows the date as day, month, year, and sends it as year-month-day", () => {
    render(<Field initial="2026-12-10" />);

    expect(screen.getByRole("button", { name: /Start date/ }).textContent).toBe(
      "10/12/2026"
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect(new FormData(form).get("startDate")).toBe("2026-12-10");
  });

  it("asks for dd/mm/yyyy while there is no date", () => {
    render(<Field />);

    expect(screen.getByRole("button", { name: /Start date/ }).textContent).toBe(
      "dd/mm/yyyy"
    );
  });

  it("picks a day in a calendar that starts on Monday", async () => {
    const onChange = vi.fn();
    render(<Field initial="2026-12-10" onChange={onChange} />);

    await userEvent.click(screen.getByRole("button", { name: /Start date/ }));
    expect(document.querySelector("th")?.textContent).toBe("Mo");
    // A regex, because the calendar prefixes "Today, " to the name of the current day.
    await userEvent.click(
      screen.getByRole("button", { name: /Tuesday, 15 December 2026/ })
    );

    expect(onChange).toHaveBeenCalledWith("2026-12-15");
    expect(screen.getByRole("button", { name: /Start date/ }).textContent).toBe(
      "15/12/2026"
    );
    expect(screen.queryByRole("grid")).toBeNull();
  });
});

describe("in a dialog", () => {
  function InDialog({ onClose }: { onClose: () => void }) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogTitle>Plan</DialogTitle>
          <Field initial="2026-12-10" />
          <label htmlFor="c">City</label>
          <Select defaultValue="a">
            <SelectTrigger id="c">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a">Porto</SelectItem>
              <SelectItem value="b">Paris</SelectItem>
            </SelectContent>
          </Select>
        </DialogContent>
      </Dialog>
    );
  }

  it("closes the calendar with Escape and leaves the dialog open", async () => {
    const onClose = vi.fn();
    render(<InDialog onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: /Start date/ }));
    expect(screen.getByRole("grid")).toBeTruthy();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("grid")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes the list of a dropdown with Escape and leaves the dialog open", async () => {
    const onClose = vi.fn();
    render(<InDialog onClose={onClose} />);
    await userEvent.click(screen.getByRole("combobox", { name: "City" }));
    expect(screen.getByRole("option", { name: "Paris" })).toBeTruthy();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("option", { name: "Paris" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens the list inside the dialog and picks an option", async () => {
    render(<InDialog onClose={() => {}} />);
    await userEvent.click(screen.getByRole("combobox", { name: "City" }));

    const option = screen.getByRole("option", { name: "Paris" });
    expect(screen.getByRole("dialog").contains(option)).toBe(true);
    await userEvent.click(option);

    expect(screen.getByRole("combobox", { name: "City" }).textContent).toBe(
      "Paris"
    );
  });
});

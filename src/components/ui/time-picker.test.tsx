/**
 * @vitest-environment jsdom
 */

import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import { chooseOption } from "@/test-support/select";
import { TimePicker } from "./time-picker";

afterEach(cleanup);

function Field({
  initial = "",
  onChange = () => {},
  disabled = false,
}: {
  initial?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <span id="t-label">Start</span>
      <TimePicker
        id="t"
        labelId="t-label"
        name="start"
        value={value}
        disabled={disabled}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </>
  );
}

const hour = () => screen.getByRole("combobox", { name: "Start hour" });
const minute = () => screen.getByRole("combobox", { name: "Start minute" });

describe("TimePicker (#230)", () => {
  it("shows a time in 24 hours, never with AM or PM (AC1)", () => {
    render(<Field initial="19:05" />);

    expect(hour().textContent).toBe("19");
    expect(minute().textContent).toBe("05");
    expect(document.body.textContent).not.toMatch(/AM|PM/i);
  });

  it("offers the hours 00 to 23", async () => {
    render(<Field />);
    await userEvent.click(hour());

    const options = (await screen.findAllByRole("option")).map(
      (o) => o.textContent
    );
    expect(options).toContain("00");
    expect(options).toContain("23");
    expect(options).not.toContain("24");
  });

  it("gives HH:mm and puts the minute at 00 when only the hour is chosen (AC4)", async () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);

    await chooseOption("Start hour", "07");

    expect(onChange).toHaveBeenLastCalledWith("07:00");
  });

  it("keeps the hour when the minute changes", async () => {
    const onChange = vi.fn();
    render(<Field initial="07:00" onChange={onChange} />);

    await chooseOption("Start minute", "30");

    expect(onChange).toHaveBeenLastCalledWith("07:30");
  });

  it("keeps a minute that is not a multiple of 5, so a generated time is not changed", () => {
    render(<Field initial="14:37" />);

    expect(minute().textContent).toBe("37");
  });

  it("clears the time with the empty hour, and the minute waits for an hour", async () => {
    const onChange = vi.fn();
    render(<Field initial="07:30" onChange={onChange} />);

    await chooseOption("Start hour", "--");

    expect(onChange).toHaveBeenLastCalledWith("");
    expect(minute().hasAttribute("disabled")).toBe(true);
  });

  it("sends the value with the form in a hidden input", () => {
    const { container } = render(<Field initial="08:15" />);

    const hidden = container.querySelector<HTMLInputElement>(
      'input[type="hidden"][name="start"]'
    );
    expect(hidden?.value).toBe("08:15");
  });

  it("can be used with the keyboard alone (AC2)", async () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);

    hour().focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)?.[0]).toMatch(/^\d\d:00$/);
  });

  it("is not changeable when disabled", () => {
    render(<Field initial="09:00" disabled />);

    expect(hour().hasAttribute("disabled")).toBe(true);
    expect(minute().hasAttribute("disabled")).toBe(true);
  });
});

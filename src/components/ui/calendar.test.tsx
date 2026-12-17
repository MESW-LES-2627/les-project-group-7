/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Calendar } from "./calendar";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Calendar", () => {
  it("marks today in bold and underlined, and lightens it in the dark theme", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 16, 12));

    render(<Calendar mode="single" defaultMonth={new Date(2026, 11, 1)} />);

    const cell = screen.getByRole("button", {
      name: /^Today, /i,
    }).parentElement;
    expect(cell?.className).toContain("[&>button]:font-bold");
    expect(cell?.className).toContain("[&>button]:underline");
    expect(cell?.className).toContain("dark:[&>button]:text-indigo-300");
  });
});

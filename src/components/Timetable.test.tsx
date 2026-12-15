/**
 * @vitest-environment jsdom
 */

import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import Timetable, { PX_PER_MINUTE } from "./Timetable";
import type {
  EditorDay,
  EditorStop,
} from "@/domain/itinerary/itinerary-editor";

const days: EditorDay[] = [
  { id: "d1", dayNumber: 1, date: "2026-12-01" },
  { id: "d2", dayNumber: 2, date: "2026-12-02" },
];

function stop(
  id: string,
  dayId: string,
  position: number,
  visitTime: string | null,
  durationMinutes: number | null = 60
): EditorStop {
  return {
    id,
    dayId,
    placeId: `p-${id}`,
    position,
    visitTime,
    durationMinutes,
    place: {
      id: `p-${id}`,
      name: `Place ${id}`,
      category: "MUSEUM",
      address: "Rua 1",
      latitude: 41.1,
      longitude: -8.6,
      priceLevel: null,
      openingHours: null,
    },
  };
}

const limits = { start: "09:00", end: "20:00" };

function renderTimetable(
  stops: EditorStop[],
  extra: Partial<Parameters<typeof Timetable>[0]> = {}
) {
  return render(
    <Timetable
      days={days}
      stops={stops}
      limits={limits}
      renderStop={(s) => <p>Content of {s.place.name}</p>}
      {...extra}
    />
  );
}

const block = (name: RegExp | string) => screen.getByRole("button", { name });

afterEach(cleanup);

describe("Timetable", () => {
  it("draws a stop with a time as a block at its minute, as long as its duration", () => {
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);

    // the grid starts at 09:00 (the start limit), so 10:00 is 60 minutes down
    const style = block(/^Place A/).parentElement!.style;
    expect(style.top).toBe(`${60 * PX_PER_MINUTE}px`);
    expect(style.height).toBe(`${60 * PX_PER_MINUTE}px`);
  });

  it("names a block with its place and its time range", () => {
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);

    expect(block("Place A, 10:00 to 11:00")).toBeTruthy();
  });

  it("puts two stops at the same time side by side, none hidden", () => {
    renderTimetable([stop("A", "d1", 1, "10:00"), stop("B", "d1", 2, "10:00")]);

    const a = block(/^Place A/).parentElement!.style;
    const b = block(/^Place B/).parentElement!.style;
    expect(a.width).toBe("50%");
    expect(b.width).toBe("50%");
    expect(a.left).toBe("0%");
    expect(b.left).toBe("50%");
  });

  it("lists a stop without a time under Without a time, not in the grid", () => {
    renderTimetable([stop("A", "d1", 1, null)]);

    const area = screen.getByRole("region", { name: "Without a time, Day 1" });
    expect(within(area).getByRole("button", { name: "Place A" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Place A/ })).toHaveLength(1);
  });

  it("keeps a stop outside the hours visible and widens the hour axis", () => {
    renderTimetable([stop("A", "d1", 1, "07:30", 30)]);

    expect(block("Place A, 07:30 to 08:00")).toBeTruthy();
    // the axis now starts at 07:00, before the start limit of 09:00
    expect(screen.getByText("07:00")).toBeTruthy();
    expect(block(/^Place A/).parentElement!.style.top).toBe(
      `${30 * PX_PER_MINUTE}px`
    );
  });

  it("shows one column for each day, with a quiet message in a day with no stops", () => {
    renderTimetable([stop("A", "d1", 1, "10:00")]);

    expect(screen.getByRole("group", { name: "Day 1" })).toBeTruthy();
    const day2 = within(screen.getByRole("group", { name: "Day 2" }));
    expect(day2.getByText("Nothing planned")).toBeTruthy();
  });

  it("opens a popover with what renderStop returns when a block is activated", async () => {
    renderTimetable([stop("A", "d1", 1, "10:00")]);
    expect(screen.queryByText("Content of Place A")).toBeNull();

    await userEvent.click(block(/^Place A/));

    expect(screen.getByText("Content of Place A")).toBeTruthy();
  });

  it("opens the popover of a stop without a time too", async () => {
    renderTimetable([stop("A", "d1", 1, null)]);

    await userEvent.click(block("Place A"));

    expect(screen.getByText("Content of Place A")).toBeTruthy();
  });

  it("says a warning in the name of the block, not by colour alone", () => {
    renderTimetable([stop("A", "d1", 1, "10:00")], {
      warningsOf: () => ({
        opening: "outside",
        outsidePersonalHours: true,
      }),
    });

    expect(
      block(
        "Place A, 10:00 to 11:00, closed at that time, outside your preferred hours"
      )
    ).toBeTruthy();
  });
});

describe("Timetable: one popover at a time", () => {
  it("opens another block with one click, and closes the first", async () => {
    renderTimetable([stop("A", "d1", 1, "10:00"), stop("B", "d1", 2, null)]);

    await userEvent.click(block(/^Place A/));
    await userEvent.click(block("Place B"));

    expect(screen.queryByText("Content of Place A")).toBeNull();
    expect(screen.getByText("Content of Place B")).toBeTruthy();
  });

  it("leaves the field it holds before a click outside closes the popover, so a field that saves on blur saves", async () => {
    const left = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], {
      renderStop: () => <input aria-label="Field" onBlur={left} />,
    });
    await userEvent.click(block(/^Place A/));
    await userEvent.click(screen.getByLabelText("Field"));
    expect(left).not.toHaveBeenCalled();

    await userEvent.click(document.body);

    expect(left).toHaveBeenCalledTimes(1);
  });

  it("clips a block at midnight: the drawn height and the end of its name stop at 24:00", () => {
    renderTimetable([stop("A", "d1", 1, "23:00", 180)]);

    const wrapper = block("Place A, 23:00 to 24:00").parentElement!;
    expect(wrapper.style.height).toBe(`${60 * PX_PER_MINUTE}px`);
    // 09:00..24:00 is the grid: the block ends where the grid ends
    const grid = wrapper.parentElement!;
    expect(
      parseFloat(wrapper.style.top) + parseFloat(wrapper.style.height)
    ).toBe(parseFloat(grid.style.height));
  });
});

describe("Timetable: the focus follows a block that changes slot", () => {
  function Harness({ initial }: { initial: string | null }) {
    const [time, setTime] = useState(initial);
    return (
      <Timetable
        days={days}
        stops={[stop("A", "d1", 1, time)]}
        limits={limits}
        renderStop={() => (
          <>
            <button onClick={() => setTime("10:00")}>Set</button>
            <button onClick={() => setTime(null)}>Clear</button>
          </>
        )}
      />
    );
  }

  it("puts the focus on the block in the grid after a time is set from its popover", async () => {
    render(<Harness initial={null} />);
    await userEvent.click(block("Place A"));
    await userEvent.click(screen.getByRole("button", { name: "Set" }));

    expect(document.activeElement).toBe(block(/^Place A, 10:00/));
    expect(screen.queryByRole("button", { name: "Set" })).toBeNull();
  });

  it("puts the focus on the block under Without a time after the time is cleared", async () => {
    render(<Harness initial="10:00" />);
    await userEvent.click(block(/^Place A/));
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(document.activeElement).toBe(block("Place A"));
  });

  it("leaves the focus alone when the person clicked elsewhere before the stop changed slot", async () => {
    const withTime = (time: string | null) => (
      <Timetable
        days={days}
        stops={[stop("A", "d1", 1, time)]}
        limits={limits}
        renderStop={() => <p>Content</p>}
      />
    );
    const { rerender } = render(withTime(null));
    await userEvent.click(block("Place A"));
    await userEvent.click(document.body);

    // the stop changes slot from outside (a save that finished, an undo)
    rerender(withTime("10:00"));

    expect(document.activeElement).toBe(document.body);
  });
});

/**
 * @vitest-environment jsdom
 */

import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@/test-support/dom";
import { fakeTimetableLayout } from "@/test-support/timetable";
import Timetable, { collisions, PX_PER_MINUTE } from "./Timetable";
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
const noop = { onMove: vi.fn(), onResize: vi.fn(), onClearTime: vi.fn() };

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
      onMove={vi.fn()}
      onResize={vi.fn()}
      onClearTime={vi.fn()}
      {...extra}
    />
  );
}

const block = (name: RegExp | string) => screen.getByRole("button", { name });

afterEach(cleanup);

// @covers US-E4-01 AC14 AC15 AC16 AC17 AC18 AC19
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
        {...noop}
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
        {...noop}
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

describe("Timetable: moving and resizing", () => {
  let restoreLayout: () => void;
  beforeEach(() => {
    restoreLayout = fakeTimetableLayout(days.map((day) => day.id));
  });
  afterEach(() => restoreLayout());

  const pickUp = async (name: RegExp | string) => {
    block(name).focus();
    await userEvent.keyboard(" ");
    // the sensor listens for the arrow keys from the next tick
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };

  it("moves a block 15 minutes at a time with the arrow keys and drops it with Space", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await userEvent.keyboard(" ");

    expect(onMove).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledWith("A", {
      dayId: "d1",
      visitTime: "10:30",
    });
    expect(screen.queryByText("Content of Place A")).toBeNull();
  });

  it("moves a block up with ArrowUp", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowUp} ");

    expect(onMove).toHaveBeenCalledWith("A", {
      dayId: "d1",
      visitTime: "09:45",
    });
  });

  it("moves a block to the next day with ArrowRight, at the same time", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowRight} ");

    expect(onMove).toHaveBeenCalledWith("A", {
      dayId: "d2",
      visitTime: "10:00",
    });
  });

  it("moves a block to the previous day with ArrowLeft, and a step down at the same time", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("B", "d2", 1, "10:00")], { onMove });

    await pickUp(/^Place B/);
    await userEvent.keyboard("{ArrowLeft}{ArrowDown} ");

    expect(onMove).toHaveBeenCalledWith("B", {
      dayId: "d1",
      visitTime: "10:15",
    });
  });

  describe("the focus after a drop", () => {
    // what the editor does: the stop is at once where it was dropped
    function Harness({ start }: { start: EditorStop[] }) {
      const [all, setAll] = useState(start);
      return (
        <Timetable
          days={days}
          stops={all}
          limits={limits}
          {...noop}
          onMove={(id, to) =>
            setAll((now) => now.map((s) => (s.id === id ? { ...s, ...to } : s)))
          }
          renderStop={() => <p>Content</p>}
        />
      );
    }

    it("stays on the block that moved to the next day, to go on with the keyboard", async () => {
      render(<Harness start={[stop("A", "d1", 1, "10:00")]} />);

      await pickUp(/^Place A/);
      await userEvent.keyboard("{ArrowRight} ");

      expect(document.activeElement).toBe(block(/^Place A/));
      expect(
        within(screen.getByRole("group", { name: "Day 2" })).getByRole(
          "button",
          { name: /^Place A/ }
        )
      ).toBe(document.activeElement);
      expect(screen.queryByText("Content")).toBeNull();
    });

    it("stays on a block that moved to another day among other timed blocks", async () => {
      render(
        <Harness
          start={[stop("A", "d1", 1, "10:00"), stop("B", "d2", 1, "13:00")]}
        />
      );

      await pickUp(/^Place A/);
      await userEvent.keyboard("{ArrowRight}{ArrowDown}{ArrowDown} ");

      expect(document.activeElement).toBe(block(/^Place A, 10:30/));
    });
  });

  it("cancels with Escape and calls nothing", async () => {
    const onMove = vi.fn();
    const onClearTime = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove, onClearTime });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowDown}{ArrowRight}{Escape}");

    expect(onMove).not.toHaveBeenCalled();
    expect(onClearTime).not.toHaveBeenCalled();
  });

  it("sends nothing when the block is dropped where it was", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove });

    await pickUp(/^Place A/);
    await userEvent.keyboard(" ");

    expect(onMove).not.toHaveBeenCalled();
  });

  it("gives a time to a stop that has none when it is dropped on the grid", async () => {
    const onMove = vi.fn();
    renderTimetable([stop("A", "d1", 1, null)], { onMove });

    // the block starts in the area under the grid: 20 steps up take it into the grid
    await pickUp("Place A");
    for (let i = 0; i < 20; i++) await userEvent.keyboard("{ArrowUp}");
    await userEvent.keyboard(" ");

    expect(onMove).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledWith("A", {
      dayId: "d1",
      visitTime: "15:15",
    });
  });

  it("clears the time of a block dropped on Without a time", async () => {
    const onClearTime = vi.fn();
    const onMove = vi.fn();
    renderTimetable(
      [stop("A", "d1", 1, "19:00", 60), stop("B", "d1", 2, null)],
      { onClearTime, onMove }
    );

    await pickUp(/^Place A/);
    for (let i = 0; i < 5; i++) await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");

    expect(onClearTime).toHaveBeenCalledWith("A");
    expect(onMove).not.toHaveBeenCalled();
  });

  it("opens the popover with a click, and not after a drop with the keyboard", async () => {
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove: vi.fn() });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowDown} ");
    expect(screen.queryByText("Content of Place A")).toBeNull();

    await userEvent.click(block(/^Place A/));
    expect(screen.getByText("Content of Place A")).toBeTruthy();
  });

  it("tells where the block is with each step, in plain words", async () => {
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove: vi.fn() });

    await pickUp(/^Place A/);
    const live = () => screen.getByRole("status").textContent;
    expect(live()).toBe("Picked up Place A at 10:00.");

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(live()).toBe("Over Day 1 at 10:30.");

    await userEvent.keyboard("{ArrowRight}");
    expect(live()).toBe("Over Day 2 at 10:30.");

    await userEvent.keyboard(" ");
    expect(live()).toBe("Dropped Place A at 10:30 on Day 2.");
  });

  it("tells that a drag was cancelled", async () => {
    renderTimetable([stop("A", "d1", 1, "10:00")], { onMove: vi.fn() });

    await pickUp(/^Place A/);
    await userEvent.keyboard("{ArrowDown}{Escape}");

    expect(screen.getByRole("status").textContent).toBe(
      "Cancelled. Place A stays at 10:00."
    );
  });

  it("changes the length with the arrow keys on the handle of the bottom edge", async () => {
    const onResize = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00", 60)], { onResize });

    const handle = screen.getByRole("button", {
      name: "Change the length of Place A",
    });
    handle.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(onResize).toHaveBeenLastCalledWith("A", 75);

    await userEvent.keyboard("{ArrowUp}");
    expect(onResize).toHaveBeenLastCalledWith("A", 45);
  });

  it("changes the length from the length that is drawn, when the block is cut at midnight", async () => {
    const onResize = vi.fn();
    // 120 minutes from 23:00 are drawn as 60: one step down is 75, not 135
    renderTimetable([stop("A", "d1", 1, "23:00", 120)], { onResize });

    screen
      .getByRole("button", { name: "Change the length of Place A" })
      .focus();
    await userEvent.keyboard("{ArrowDown}");

    expect(onResize).toHaveBeenLastCalledWith("A", 75);
  });

  it("changes the length with a drag of the handle, and shows it while it moves", () => {
    const onResize = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00", 60)], { onResize });
    const handle = screen.getByRole("button", {
      name: "Change the length of Place A",
    });
    const wrapper = block(/^Place A/).parentElement!;

    fireEvent.pointerDown(handle, { clientY: 200, pointerId: 1 });
    // 45 px down are 30 minutes
    fireEvent.pointerMove(handle, { clientY: 245, pointerId: 1 });
    expect(wrapper.style.height).toBe(`${90 * PX_PER_MINUTE}px`);
    expect(onResize).not.toHaveBeenCalled();

    fireEvent.pointerUp(handle, { clientY: 245, pointerId: 1 });
    expect(onResize).toHaveBeenCalledWith("A", 90);
    expect(wrapper.style.height).toBe(`${60 * PX_PER_MINUTE}px`);
  });

  it("gives the resize handle a 24 px hit area only on a tall block", () => {
    renderTimetable([
      stop("A", "d1", 1, "10:00", 15),
      stop("B", "d1", 2, "12:00", 90),
    ]);
    const handle = (name: string) =>
      screen.getByRole("button", { name: `Change the length of ${name}` });

    expect(handle("Place A").className).not.toContain("before:-top-4");
    expect(handle("Place B").className).toContain("before:-top-4");
  });

  it("does not resize with a drag of another mouse button", () => {
    const onResize = vi.fn();
    renderTimetable([stop("A", "d1", 1, "10:00", 60)], { onResize });
    const handle = screen.getByRole("button", {
      name: "Change the length of Place A",
    });

    fireEvent.pointerDown(handle, { clientY: 200, pointerId: 1, button: 2 });
    fireEvent.pointerUp(handle, { clientY: 245, pointerId: 1, button: 2 });

    expect(onResize).not.toHaveBeenCalled();
  });

  it("tells a screen reader which keys change the length", () => {
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    const handle = screen.getByRole("button", {
      name: "Change the length of Place A",
    });

    expect(handle.getAttribute("aria-keyshortcuts")).toBe("ArrowUp ArrowDown");
    expect(handle.getAttribute("aria-description")).toBe(
      "Arrow up or down changes the length by 15 minutes"
    );
  });

  it("has no handle for a stop without a time", () => {
    renderTimetable([stop("A", "d1", 1, null)]);

    expect(
      screen.queryByRole("button", { name: /Change the length/ })
    ).toBeNull();
  });
});

// @covers US-E4-01 AC24
describe("Timetable: day headers and Without a time stay in view", () => {
  // The timetable is in a box that scrolls sideways, so `position: sticky` cannot stick to the window:
  // the box measures how far the page has scrolled and moves the two edges by that much.
  const scrollerRect = (top: number, height: number) =>
    vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return this.getAttribute("aria-label") === "Timetable of the trip"
          ? ({ top, height, bottom: top + height } as DOMRect)
          : ({ top: 0, height: 0, bottom: 0 } as DOMRect);
      });
  const stuck = () => {
    // the two values are on the box that holds the scrollbar and the region, so both read them
    const style = screen.getByRole("region", {
      name: "Timetable of the trip",
    }).parentElement!.style;
    return [
      style.getPropertyValue("--stick-top"),
      style.getPropertyValue("--stick-bottom"),
    ];
  };

  afterEach(() => vi.restoreAllMocks());

  it("moves the day headers down by what the page has scrolled past the top of the timetable", () => {
    scrollerRect(-300, 1200);
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    act(() => void window.dispatchEvent(new Event("scroll")));

    return vi.waitFor(() => expect(stuck()[0]).toBe("300px"));
  });

  it("keeps the headers where they are while the top of the timetable is in view", () => {
    scrollerRect(80, 1200);
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    act(() => void window.dispatchEvent(new Event("scroll")));

    return vi.waitFor(() => expect(stuck()[0]).toBe("0px"));
  });

  it("shows a scrollbar above the timetable when the days do not fit, and the two move together", () => {
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    const region = screen.getByRole("region", {
      name: "Timetable of the trip",
    });
    const bar = region.parentElement!.querySelector<HTMLElement>(
      "[data-scrollbar-top]"
    )!;
    // jsdom has no layout: the sizes and the scroll position are given by hand
    const give = (el: HTMLElement, width: number, shown: number) => {
      let left = 0;
      Object.defineProperty(el, "scrollWidth", {
        value: width,
        configurable: true,
      });
      Object.defineProperty(el, "clientWidth", {
        value: shown,
        configurable: true,
      });
      Object.defineProperty(el, "scrollLeft", {
        get: () => left,
        set: (value: number) => (left = value),
        configurable: true,
      });
    };
    give(region, 2000, 800);
    give(bar, 800, 800);

    act(() => void window.dispatchEvent(new Event("resize")));
    return vi.waitFor(() => {
      expect(bar.style.display).not.toBe("none");
      expect((bar.firstElementChild as HTMLElement).style.width).toBe("2000px");

      bar.scrollLeft = 300;
      fireEvent.scroll(bar);
      expect(region.scrollLeft).toBe(300);

      region.scrollLeft = 500;
      fireEvent.scroll(region);
      expect(bar.scrollLeft).toBe(500);
    });
  });

  it("has no scrollbar above the timetable when every day fits", () => {
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    const bar = screen
      .getByRole("region", { name: "Timetable of the trip" })
      .parentElement!.querySelector<HTMLElement>("[data-scrollbar-top]")!;

    expect(bar.style.display).toBe("none");
  });

  it("never moves the headers past the end of the timetable", () => {
    scrollerRect(-5000, 1200);
    renderTimetable([stop("A", "d1", 1, "10:00", 60)]);
    act(() => void window.dispatchEvent(new Event("scroll")));

    return vi.waitFor(() => expect(parseFloat(stuck()[0])).toBeLessThan(1200));
  });
});

describe("Timetable: a drop on the Without a time area where it is shown", () => {
  const rect = (top: number, bottom: number) =>
    ({
      top,
      bottom,
      left: 0,
      right: 200,
      width: 200,
      height: bottom - top,
    }) as DOMRect;
  const container = (id: string, shownAt: DOMRect) => ({
    id,
    node: { current: { getBoundingClientRect: () => shownAt } },
  });

  it("takes the drop for the area moved up over the grid, although dnd-kit measured it below", () => {
    const [first] = collisions({
      pointerCoordinates: { x: 100, y: 720 },
      droppableContainers: [
        container("grid:d1", rect(100, 1300)),
        container("without:d1", rect(700, 750)),
      ],
      // the rects of dnd-kit ignore the transform: the area is still under the grid
      droppableRects: new Map([
        ["grid:d1", rect(100, 1300)],
        ["without:d1", rect(1300, 1350)],
      ]),
    } as unknown as Parameters<typeof collisions>[0]);

    expect(first.id).toBe("without:d1");
  });
});

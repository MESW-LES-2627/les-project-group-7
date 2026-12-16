"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type Modifier,
  type Over,
} from "@dnd-kit/core";
import { TriangleAlert } from "lucide-react";
import { CategorySymbol } from "@/components/CategorySymbol";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getCategoryConfig } from "@/domain/catalog/categories";
import type {
  EditorDay,
  EditorStop,
} from "@/domain/itinerary/itinerary-editor";
import type { StopWarnings } from "@/domain/itinerary/stop-warnings";
import { defaultDurationMinutes } from "@/domain/itinerary/duration";
import { formatDayLabel } from "@/domain/trips/trip-labels";
import {
  SNAP_MINUTES,
  dropTarget,
  durationAfterResize,
  hourRange,
  layoutDay,
  timeToMinutes,
  type DropTarget,
  type TimetableBlock,
} from "@/domain/itinerary/timetable";

/** 15 minutes are a row of 22.5 px, enough for the name of a place on one line. */
export const PX_PER_MINUTE = 1.5;
// From this drawn height (48 minutes) the hit area of the resize handle may reach 24 px up.
const TALL_BLOCK_PX = 72;

const AXIS_WIDTH = "3.5rem";
/** The height of a day header (h-12), in px at the base size of 16px. */
const HEADER_PX = 48;
const STEP_PX = SNAP_MINUTES * PX_PER_MINUTE;

/** The grid of a day, and the area under it for the stops without a time, are what a block is dropped on. */
const gridId = (dayId: string) => `grid:${dayId}`;
const withoutId = (dayId: string) => `without:${dayId}`;

/** What a dragged block carries: the stop (not the node) says where it comes from. */
interface DragData {
  stopId: string;
}

// Space picks up and drops (Enter keeps opening the popover), Escape cancels. An arrow moves the block
// by 15 minutes (up, down) or by a column (left, right).
const keyboardCodes = {
  start: ["Space"],
  cancel: ["Escape"],
  end: ["Space"],
};

const coordinateGetter: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates: { x, y }, context }
) => {
  const column = [...context.droppableRects].find(([id]) =>
    String(id).startsWith("grid:")
  )?.[1];
  switch (event.code) {
    case "ArrowDown":
      return { x, y: y + STEP_PX };
    case "ArrowUp":
      return { x, y: y - STEP_PX };
    case "ArrowRight":
      return { x: x + (column?.width ?? 0), y };
    case "ArrowLeft":
      return { x: x - (column?.width ?? 0), y };
  }
};

// A drop on Without a time wins where it covers a grid (it sticks to the bottom of the view).
export const collisions: CollisionDetection = (args) => {
  // dnd-kit measures a drop target without its transform, and the Without a time areas are moved by
  // one to stay in view (see the effect in Timetable): read where they are on the screen now
  const at = args.pointerCoordinates;
  const shown =
    at &&
    args.droppableContainers.find((container) => {
      if (!String(container.id).startsWith("without:")) return false;
      const rect = container.node.current?.getBoundingClientRect();
      return (
        rect !== undefined &&
        at.x >= rect.left &&
        at.x <= rect.right &&
        at.y >= rect.top &&
        at.y <= rect.bottom
      );
    });
  if (shown) return [{ id: shown.id }];
  const under = pointerWithin(args);
  return under.length > 0
    ? [...under].sort(
        (a, b) =>
          Number(String(b.id).startsWith("without:")) -
          Number(String(a.id).startsWith("without:"))
      )
    : rectIntersection(args);
};

/** The block snaps to the 15-minute rows of the grid it is over, while it is dragged. */
const snapToRows: Modifier = ({ transform, draggingNodeRect, over }) => {
  if (!draggingNodeRect || over?.data.current?.kind !== "grid")
    return transform;
  const row = (draggingNodeRect.top + transform.y - over.rect.top) / STEP_PX;
  return {
    ...transform,
    y: transform.y + (Math.round(row) - row) * STEP_PX,
  };
};

/** Moved by the box of the timetable to stay at the top of the window: see the effect in Timetable. */
const STICK_TOP = { transform: "translateY(var(--stick-top, 0px))" };

const NO_WARNINGS: StopWarnings = {
  opening: null,
  outsidePersonalHours: false,
};

interface TimetableProps {
  days: EditorDay[];
  stops: EditorStop[];
  /** The hour limits of the itinerary; the grid grows past them for a stop that is outside. */
  limits: { start: string; end: string };
  /** The content of the popover of a stop. `close` shuts the popover. */
  renderStop: (stop: EditorStop, close: () => void) => ReactNode;
  /** The warnings of #67 of a stop, shown in its block. */
  warningsOf?: (stop: EditorStop) => StopWarnings;
  /** The day that new places go to; its column is scrolled into view when it changes. */
  activeDayId?: string;
  /** The header of a day was pressed: it is the day that new places go to now. */
  onSelectDay?: (dayId: string) => void;
  /** A block was dropped on a time of a day: one request for the day and the time. */
  onMove: (stopId: string, to: { dayId: string; visitTime: string }) => void;
  /** The bottom edge of a block was dragged, or its handle used with the keyboard. */
  onResize: (stopId: string, durationMinutes: number) => void;
  /** A block was dropped on Without a time of its own day. */
  onClearTime: (stopId: string) => void;
}

/** The minutes of a block inside its day: it is cut at midnight, so its end reads 24:00 at most. */
const blockMinutes = (block: TimetableBlock) =>
  Math.min(block.durationMinutes, 24 * 60 - block.startMinutes);

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function warningTexts({ opening, outsidePersonalHours }: StopWarnings) {
  return [
    opening === "outside" ? "closed at that time" : null,
    outsidePersonalHours ? "outside your preferred hours" : null,
  ].filter((text): text is string => text !== null);
}

export default function Timetable({
  days,
  stops,
  limits,
  renderStop,
  warningsOf = () => NO_WARNINGS,
  activeDayId,
  onSelectDay,
  onMove,
  onResize,
  onClearTime,
}: TimetableProps) {
  const scroller = useRef<HTMLDivElement>(null);
  // The box that holds the scrollbar above and the timetable: the two values of the effect below are set on it
  const box = useRef<HTMLDivElement>(null);
  // A second scrollbar, above the headers. The one of the timetable is at its bottom, and the page has
  // to scroll to the end of a day to reach it. Both move together; the bottom one is hidden.
  const topBar = useRef<HTMLDivElement>(null);
  const topBarWidth = useRef<HTMLDivElement>(null);
  const { startHour, endHour } = hourRange(stops, limits);
  const sensors = useSensors(
    // a plain click stays a click: the block opens its popover, it is not a drag of 0 px
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { keyboardCodes, coordinateGetter })
  );
  // The block that is dragged and where it would land now: the overlay and the announcements say it.
  const [drag, setDrag] = useState<{
    stop: EditorStop;
    target: DropTarget | null;
  } | null>(null);

  const stopOf = (active: Active) =>
    stops.find(
      (stop) =>
        stop.id === (active.data.current as DragData | undefined)?.stopId
    );
  const targetOf = (active: Active, over: Over | null) => {
    const stop = stopOf(active);
    const rect = active.rect.current.translated;
    const data = over?.data.current;
    if (!stop || !rect || !over || !data) return null;
    return dropTarget({
      stop,
      over:
        data.kind === "grid"
          ? { kind: "grid", dayId: data.dayId, top: over.rect.top }
          : { kind: "without", dayId: data.dayId },
      blockTop: rect.top,
      startHour,
      pxPerMinute: PX_PER_MINUTE,
    });
  };
  const track = (active: Active, over: Over | null) => {
    const target = targetOf(active, over);
    setDrag((now) =>
      now &&
      now.target?.dayId === target?.dayId &&
      now.target?.visitTime === target?.visitTime
        ? now
        : now && { ...now, target }
    );
    return target;
  };

  const justPickedUp = useRef(false);
  const dayName = (dayId: string) =>
    `Day ${days.find((day) => day.id === dayId)?.dayNumber}`;
  const where = (target: DropTarget) =>
    target.visitTime
      ? `at ${target.visitTime} on ${dayName(target.dayId)}`
      : `without a time on ${dayName(target.dayId)}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      justPickedUp.current = true;
      const stop = stopOf(active);
      return stop
        ? `Picked up ${stop.place.name}${stop.visitTime ? ` at ${stop.visitTime}` : " without a time"}.`
        : undefined;
    },
    onDragMove: ({ active, over }) => announceOver(active, over),
    // At pick-up the block is "over" its own day at once: that must not hide "Picked up".
    onDragOver: ({ active, over }) =>
      justPickedUp.current
        ? ((justPickedUp.current = false), undefined)
        : announceOver(active, over),
    onDragEnd: ({ active, over }) => {
      const stop = stopOf(active);
      const target = targetOf(active, over);
      return stop && target
        ? `Dropped ${stop.place.name} ${where(target)}.`
        : stop && `Dropped ${stop.place.name} where it was.`;
    },
    onDragCancel: ({ active }) => {
      const stop = stopOf(active);
      return stop
        ? `Cancelled. ${stop.place.name} stays ${stop.visitTime ? `at ${stop.visitTime}` : "without a time"}.`
        : undefined;
    },
  };
  function announceOver(active: Active, over: Over | null) {
    const target = targetOf(active, over);
    if (!target) return undefined;
    return target.visitTime
      ? `Over ${dayName(target.dayId)} at ${target.visitTime}.`
      : `Over Without a time, ${dayName(target.dayId)}.`;
  }

  function drop({ active, over }: DragEndEvent) {
    const stop = stopOf(active);
    const target = targetOf(active, over);
    setDrag(null);
    if (!stop || !target?.changed) return;
    if (target.visitTime === null) onClearTime(stop.id);
    else onMove(stop.id, { dayId: target.dayId, visitTime: target.visitTime });
  }

  // the length that the dragged block would have, to say its time range in the overlay
  const overlayRange = (stop: EditorStop, target: DropTarget | null) => {
    const start = target?.visitTime ?? stop.visitTime;
    if (!target?.visitTime && target) return "No time";
    if (!start) return null;
    const minutes =
      stop.durationMinutes ?? defaultDurationMinutes(stop.place.category);
    const from = timeToMinutes(start);
    return `${clock(from)} to ${clock(Math.min(from + minutes, 24 * 60))}`;
  };

  const gridHeight = (endHour - startHour) * 60 * PX_PER_MINUTE;
  const hours = Array.from(
    { length: endHour - startHour },
    (_, i) => startHour + i
  );

  // The stop whose block or popover holds the focus, and the slot (grid or Without a time) of each
  // stop. A stop that changes slot (or day) gets a new block, so the focus it had is put on the new one.
  const focusIn = useRef<string | null>(null);
  const slots = useRef(new Map<string, string>());
  const slotOf = (stop: EditorStop) =>
    `${stop.dayId}|${stop.visitTime !== null}`;
  useEffect(() => {
    // a click on something other than a block or a popover moves the focus on purpose
    const forget = (event: Event) => {
      if (!(event.target as HTMLElement).closest?.("[data-stop-id]"))
        focusIn.current = null;
    };
    document.addEventListener("pointerdown", forget, true);
    return () => document.removeEventListener("pointerdown", forget, true);
  }, []);
  useEffect(() => {
    const id = focusIn.current;
    const moved = stops.find(
      (stop) =>
        stop.id === id &&
        slots.current.has(stop.id) &&
        slots.current.get(stop.id) !== slotOf(stop)
    );
    if (
      moved &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      scroller.current
        ?.querySelector<HTMLElement>(`button[data-stop-id="${moved.id}"]`)
        ?.focus();
    }
    slots.current = new Map(stops.map((stop) => [stop.id, slotOf(stop)]));
  }, [stops]);

  // The box scrolls sideways, so a `sticky` header would stick to the box and never to the window,
  // where the page scrolls. Instead, the box says how far the page has scrolled past its top and its
  // bottom, and the headers and the Without a time areas move by that much (the page stays the only
  // vertical scroll, AC24).
  useEffect(() => {
    const scrolling = scroller.current;
    const holder = box.current;
    const bar = topBar.current;
    const barWidth = topBarWidth.current;
    if (!scrolling || !holder || !bar || !barWidth) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      // The bar shows only when the days do not fit; it is as wide as the timetable, so it scrolls as far
      const overflowing = scrolling.scrollWidth > scrolling.clientWidth;
      bar.style.display = overflowing ? "" : "none";
      barWidth.style.width = `${scrolling.scrollWidth}px`;

      // The bar and the headers stick to the top of the window: the bar first, the headers under it
      const rect = scrolling.getBoundingClientRect();
      const room = Math.max(0, rect.height - HEADER_PX);
      const past = (px: number) => Math.min(Math.max(0, px), room);
      holder.style.setProperty(
        "--stick-top",
        `${past(bar.offsetHeight - rect.top)}px`
      );
      holder.style.setProperty(
        "--stick-bottom",
        `${-past(rect.bottom - document.documentElement.clientHeight)}px`
      );
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const resized =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    resized?.observe(scrolling);
    if (scrolling.firstElementChild)
      resized?.observe(scrolling.firstElementChild);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resized?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const column = scroller.current?.querySelector<HTMLElement>(
      `[data-day="${activeDayId}"]`
    );
    const axis = scroller.current?.querySelector<HTMLElement>("[data-axis]");
    // jsdom has no scrollTo. The scroller is the offset parent, so offsetLeft counts from its edge;
    // the sticky axis covers the first part of the view.
    if (column && axis)
      scroller.current?.scrollTo?.({
        left: column.offsetLeft - axis.offsetWidth,
      });
  }, [activeDayId]);

  return (
    <DndContext
      // a fixed id keeps the aria-describedby of the blocks the same on the server and in the browser
      id="timetable-dnd"
      sensors={sensors}
      collisionDetection={collisions}
      modifiers={[snapToRows]}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To move a block, press Space. Then use the up and down arrow keys to move it by 15 minutes, the left and right arrow keys to move it to another day, and Space to drop it. Press Escape to cancel.",
        },
      }}
      onDragStart={({ active }) => {
        const stop = stopOf(active);
        if (stop) setDrag({ stop, target: null });
      }}
      onDragMove={({ active, over }) => track(active, over)}
      onDragOver={({ active, over }) => track(active, over)}
      onDragEnd={drop}
      onDragCancel={() => setDrag(null)}
    >
      <div ref={box}>
        <div
          ref={topBar}
          data-scrollbar-top
          aria-hidden
          // the bar is for the mouse: the keyboard scrolls the timetable itself (it is focusable)
          onScroll={(event) => {
            const own = event.currentTarget;
            if (
              scroller.current &&
              scroller.current.scrollLeft !== own.scrollLeft
            )
              scroller.current.scrollLeft = own.scrollLeft;
          }}
          className="relative z-20 overflow-x-auto overflow-y-hidden bg-white"
          style={{ ...STICK_TOP, display: "none" }}
        >
          <div ref={topBarWidth} className="h-px" />
        </div>
        <div
          ref={scroller}
          className="relative overflow-x-auto rounded-b-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(event) => {
            const own = event.currentTarget;
            if (topBar.current && topBar.current.scrollLeft !== own.scrollLeft)
              topBar.current.scrollLeft = own.scrollLeft;
          }}
          // a box that scrolls sideways (many days) has to be reachable from the keyboard
          tabIndex={0}
          role="region"
          aria-label="Timetable of the trip"
          onFocus={(event) => {
            focusIn.current =
              (event.target as HTMLElement)
                .closest("[data-stop-id]")
                ?.getAttribute("data-stop-id") ?? null;
          }}
        >
          <div className="flex min-w-max">
            <div
              aria-hidden
              data-axis
              className="sticky left-0 z-20 shrink-0 border-r border-slate-100 bg-white"
              style={{ width: AXIS_WIDTH }}
            >
              <div
                className="relative z-10 h-12 border-b border-slate-100 bg-white"
                style={STICK_TOP}
              />
              <div className="relative" style={{ height: gridHeight }}>
                {hours.map((hour) => (
                  <span
                    key={hour}
                    className="absolute right-2 -translate-y-1/2 text-xs text-slate-500 first:translate-y-0"
                    style={{ top: (hour - startHour) * 60 * PX_PER_MINUTE }}
                  >
                    {clock(hour * 60)}
                  </span>
                ))}
              </div>
            </div>

            {days.map((day) => (
              <DayColumn
                key={day.id}
                day={day}
                stops={stops.filter((stop) => stop.dayId === day.id)}
                startHour={startHour}
                gridHeight={gridHeight}
                hours={hours}
                active={day.id === activeDayId}
                count={stops.filter((stop) => stop.dayId === day.id).length}
                onSelect={onSelectDay}
                renderStop={renderStop}
                warningsOf={warningsOf}
                onResize={onResize}
              />
            ))}
          </div>
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {drag && (
          <div
            className={cn(
              blockClass(drag.stop, drag.stop.visitTime !== null),
              "cursor-grabbing shadow-lg"
            )}
          >
            <BlockFace
              stop={drag.stop}
              range={overlayRange(drag.stop, drag.target)}
              problems={false}
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DayColumn({
  day,
  stops,
  startHour,
  gridHeight,
  hours,
  active,
  count,
  onSelect,
  renderStop,
  warningsOf,
  onResize,
}: {
  day: EditorDay;
  stops: EditorStop[];
  startHour: number;
  gridHeight: number;
  hours: number[];
  active: boolean;
  count: number;
  onSelect: TimetableProps["onSelectDay"];
  renderStop: TimetableProps["renderStop"];
  warningsOf: (stop: EditorStop) => StopWarnings;
  onResize: TimetableProps["onResize"];
}) {
  const { blocks, withoutTime } = layoutDay(stops);
  const stopOf = (block: TimetableBlock) =>
    stops.find((stop) => stop.id === block.stopId) as EditorStop;
  const [, date] = formatDayLabel(day.dayNumber, day.date).split(" — ");

  // Without a time only takes a block of its own day (a drop there clears the time, it does not move
  // the stop). It shows while a block with a time is dragged, so there is somewhere to drop it.
  const dragged = useDndContext().active?.data.current as DragData | undefined;
  const draggedHere = stops.find((stop) => stop.id === dragged?.stopId);
  const grid = useDroppable({
    id: gridId(day.id),
    data: { kind: "grid", dayId: day.id },
  });
  const tray = useDroppable({
    id: withoutId(day.id),
    data: { kind: "without", dayId: day.id },
    disabled: !draggedHere,
  });

  return (
    <div
      role="group"
      aria-label={`Day ${day.dayNumber}`}
      data-day={day.id}
      className="min-w-56 flex-1 border-r border-slate-100 last:border-r-0"
    >
      {/* The header is the only way to choose the day: there is no second row of buttons above the timetable */}
      <button
        type="button"
        aria-pressed={active}
        aria-label={`Day ${day.dayNumber}, ${count === 1 ? "1 place" : `${count} places`}`}
        onClick={() => onSelect?.(day.id)}
        className={cn(
          "relative z-10 flex h-12 w-full flex-col justify-center border-b border-slate-100 bg-white px-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600",
          active && "border-b-2 border-b-indigo-600"
        )}
        style={STICK_TOP}
      >
        <span className="text-sm font-semibold leading-tight">
          Day {day.dayNumber}
        </span>
        <span className="text-xs text-slate-500">{date}</span>
      </button>

      <div
        ref={grid.setNodeRef}
        data-grid={day.id}
        className="relative"
        style={{ height: gridHeight }}
      >
        {hours.map((hour) => (
          <div
            key={hour}
            aria-hidden
            className="absolute inset-x-0 border-t border-slate-100"
            style={{ top: (hour - startHour) * 60 * PX_PER_MINUTE }}
          />
        ))}
        {stops.length === 0 && (
          <p className="absolute inset-x-0 top-6 px-3 text-center text-sm text-slate-500">
            Nothing planned
          </p>
        )}
        {blocks.map((block) => (
          <PlacedBlock
            key={block.stopId}
            block={block}
            stop={stopOf(block)}
            startHour={startHour}
            warnings={warningsOf(stopOf(block))}
            renderStop={renderStop}
            onResize={onResize}
          />
        ))}
      </div>

      {(withoutTime.length > 0 || draggedHere) && (
        <section
          ref={tray.setNodeRef}
          data-without={day.id}
          aria-label={`Without a time, Day ${day.dayNumber}`}
          className={cn(
            "relative z-10 space-y-1 border-t border-slate-200 bg-white p-2",
            tray.isOver && "bg-indigo-50 ring-2 ring-inset ring-indigo-600"
          )}
          style={{ transform: "translateY(var(--stick-bottom, 0px))" }}
        >
          <p className="text-xs font-medium text-slate-600">Without a time</p>
          <ul className="space-y-1">
            {withoutTime.map((stop) => (
              <li key={stop.id}>
                <StopBlock
                  stop={stop}
                  range={null}
                  warnings={NO_WARNINGS}
                  renderStop={renderStop}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A block of the grid: where its time puts it, and the handle on its bottom edge. */
function PlacedBlock({
  block,
  stop,
  startHour,
  warnings,
  renderStop,
  onResize,
}: {
  block: TimetableBlock;
  stop: EditorStop;
  startHour: number;
  warnings: StopWarnings;
  renderStop: TimetableProps["renderStop"];
  onResize: TimetableProps["onResize"];
}) {
  // The length while the handle is dragged: the block shows it, and a request goes out on release.
  const [live, setLive] = useState<number | null>(null);
  const shown = { ...block, durationMinutes: live ?? block.durationMinutes };

  return (
    <div
      className="group absolute p-px"
      style={{
        top: (block.startMinutes - startHour * 60) * PX_PER_MINUTE,
        // the grid ends at midnight, a block that runs past it is cut there
        height: blockMinutes(shown) * PX_PER_MINUTE,
        left: `${(block.lane / block.lanes) * 100}%`,
        width: `${100 / block.lanes}%`,
      }}
    >
      <StopBlock
        stop={stop}
        range={`${clock(block.startMinutes)} to ${clock(block.startMinutes + blockMinutes(shown))}`}
        warnings={warnings}
        renderStop={renderStop}
      />
      <ResizeHandle
        stop={stop}
        // the length that is drawn, not the stored one: a block cut at midnight must not jump by the cut part
        minutes={blockMinutes(block)}
        // a short block keeps its body free: the hit area reaches above the 8 px strip only on a tall one
        tall={blockMinutes(shown) * PX_PER_MINUTE >= TALL_BLOCK_PX}
        onPreview={setLive}
        onResize={onResize}
      />
    </div>
  );
}

/** A real control, not only a drag zone: the arrow keys change the length by 15 minutes. */
function ResizeHandle({
  stop,
  minutes,
  tall,
  onPreview,
  onResize,
}: {
  stop: EditorStop;
  minutes: number;
  tall: boolean;
  onPreview: (minutes: number | null) => void;
  onResize: TimetableProps["onResize"];
}) {
  const startY = useRef<number | null>(null);
  const lengthAt = (clientY: number) =>
    durationAfterResize(
      minutes,
      clientY - (startY.current ?? clientY),
      PX_PER_MINUTE
    );

  return (
    // aria-description is ARIA 1.3: the lint rule does not know it yet
    // eslint-disable-next-line jsx-a11y/role-supports-aria-props
    <button
      type="button"
      aria-label={`Change the length of ${stop.place.name}`}
      aria-keyshortcuts="ArrowUp ArrowDown"
      aria-description="Arrow up or down changes the length by 15 minutes"
      className={`absolute inset-x-3 bottom-0 flex h-2 cursor-ns-resize touch-none items-end justify-center opacity-0 ${tall ? "before:absolute before:inset-x-0 before:-top-4 before:bottom-0 before:content-['']" : ""} focus-visible:opacity-100 focus-visible:outline-none group-hover:opacity-100`}
      onPointerDown={(event) => {
        // Only the main button resizes: a right-click drag must not
        if (event.button !== 0) return;
        startY.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (startY.current !== null) onPreview(lengthAt(event.clientY));
      }}
      onPointerUp={(event) => {
        if (startY.current === null) return;
        const next = lengthAt(event.clientY);
        startY.current = null;
        onPreview(null);
        if (next !== minutes) onResize(stop.id, next);
      }}
      onPointerCancel={() => {
        startY.current = null;
        onPreview(null);
      }}
      onKeyDown={(event) => {
        const step =
          event.key === "ArrowDown"
            ? STEP_PX
            : event.key === "ArrowUp"
              ? -STEP_PX
              : 0;
        if (step === 0) return;
        event.preventDefault();
        const next = durationAfterResize(minutes, step, PX_PER_MINUTE);
        if (next !== minutes) onResize(stop.id, next);
      }}
    >
      <span className="mb-px h-1 w-10 rounded-full bg-slate-600/60 group-focus-within:bg-indigo-600" />
    </button>
  );
}

const blockClass = (stop: EditorStop, timed: boolean) => {
  const config = getCategoryConfig(stop.place.category);
  return cn(
    "flex h-full w-full items-start gap-1 overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-xs leading-snug",
    !timed && "h-auto items-center py-1.5",
    config.bgColor,
    config.borderColor,
    config.textColor,
    // A solid edge in the colour of the text: the category is read at a glance, also in a short block
    "border-l-[3px] border-l-current"
  );
};

function BlockFace({
  stop,
  range,
  problems,
}: {
  stop: EditorStop;
  range: string | null;
  problems: boolean;
}) {
  const config = getCategoryConfig(stop.place.category);
  return (
    <>
      <CategorySymbol
        type={config.iconType}
        aria-hidden
        className="mt-px h-3.5 w-3.5 shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{stop.place.name}</span>
        {range && (
          <span className="block truncate opacity-80">
            {range.replace(" to ", "–")}
          </span>
        )}
      </span>
      {problems && (
        <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0" />
      )}
    </>
  );
}

function StopBlock({
  stop,
  range,
  warnings,
  renderStop,
}: {
  stop: EditorStop;
  range: string | null;
  warnings: StopWarnings;
  renderStop: TimetableProps["renderStop"];
}) {
  const [open, setOpen] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const problems = warningTexts(warnings);
  const name = [stop.place.name, range, ...problems]
    .filter((part) => part !== null)
    .join(", ");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `stop:${stop.id}`,
    data: { stopId: stop.id } satisfies DragData,
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // A click outside closes the popover before the focus leaves its field: leave it first, so
        // a field that saves on blur (the time of a stop) saves.
        if (!next && content.current?.contains(document.activeElement))
          (document.activeElement as HTMLElement).blur();
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          {...attributes}
          {...listeners}
          ref={setNodeRef}
          aria-label={name}
          data-stop-id={stop.id}
          title={name}
          // Space picks the block up and drops it: its key-up must not click the button (open the popover)
          onKeyUp={(event) => {
            if (event.key === " ") event.preventDefault();
          }}
          className={cn(
            blockClass(stop, range !== null),
            "cursor-grab focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1",
            isDragging && "opacity-40"
          )}
        >
          <BlockFace stop={stop} range={range} problems={problems.length > 0} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={content}
        data-stop-id={stop.id}
        aria-label={stop.place.name}
        className="w-80"
      >
        {renderStop(stop, () => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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
import { formatDayLabel } from "@/domain/trips/trip-labels";
import {
  hourRange,
  layoutDay,
  type TimetableBlock,
} from "@/domain/itinerary/timetable";

/** 15 minutes are a row of 22.5 px, enough for the name of a place on one line. */
export const PX_PER_MINUTE = 1.5;

const AXIS_WIDTH = "3.5rem";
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
}: TimetableProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const { startHour, endHour } = hourRange(stops, limits);
  const gridHeight = (endHour - startHour) * 60 * PX_PER_MINUTE;
  const hours = Array.from(
    { length: endHour - startHour },
    (_, i) => startHour + i
  );

  // The stop whose block or popover holds the focus, and the slot (grid or Without a time) of each
  // stop. A stop that changes slot gets a new block, so the focus it had is put on the new one.
  const focusIn = useRef<string | null>(null);
  const timed = useRef(new Map<string, boolean>());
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
        timed.current.has(stop.id) &&
        timed.current.get(stop.id) !== (stop.visitTime !== null)
    );
    if (
      moved &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      scroller.current
        ?.querySelector<HTMLElement>(`button[data-stop-id="${moved.id}"]`)
        ?.focus();
    }
    timed.current = new Map(
      stops.map((stop) => [stop.id, stop.visitTime !== null])
    );
  }, [stops]);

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
    <div
      ref={scroller}
      className="relative max-h-[75vh] overflow-auto rounded-b-2xl"
      // a scrolling box has to be reachable from the keyboard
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
          <div className="sticky top-0 z-10 h-12 border-b border-slate-100 bg-white" />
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
            renderStop={renderStop}
            warningsOf={warningsOf}
          />
        ))}
      </div>
    </div>
  );
}

function DayColumn({
  day,
  stops,
  startHour,
  gridHeight,
  hours,
  active,
  renderStop,
  warningsOf,
}: {
  day: EditorDay;
  stops: EditorStop[];
  startHour: number;
  gridHeight: number;
  hours: number[];
  active: boolean;
  renderStop: TimetableProps["renderStop"];
  warningsOf: (stop: EditorStop) => StopWarnings;
}) {
  const { blocks, withoutTime } = layoutDay(stops);
  const stopOf = (block: TimetableBlock) =>
    stops.find((stop) => stop.id === block.stopId) as EditorStop;
  const [, date] = formatDayLabel(day.dayNumber, day.date).split(" — ");

  return (
    <div
      role="group"
      aria-label={`Day ${day.dayNumber}`}
      data-day={day.id}
      className="min-w-56 flex-1 border-r border-slate-100 last:border-r-0"
    >
      <div
        className={cn(
          "sticky top-0 z-10 flex h-12 flex-col justify-center border-b border-slate-100 bg-white px-3",
          active && "border-b-2 border-b-indigo-600"
        )}
      >
        <p className="text-sm font-semibold leading-tight">
          Day {day.dayNumber}
        </p>
        <p className="text-xs text-slate-500">{date}</p>
      </div>

      <div className="relative" style={{ height: gridHeight }}>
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
        {blocks.map((block) => {
          const stop = stopOf(block);
          return (
            <div
              key={block.stopId}
              className="absolute p-px"
              style={{
                top: (block.startMinutes - startHour * 60) * PX_PER_MINUTE,
                // the grid ends at midnight, a block that runs past it is cut there
                height: blockMinutes(block) * PX_PER_MINUTE,
                left: `${(block.lane / block.lanes) * 100}%`,
                width: `${100 / block.lanes}%`,
              }}
            >
              <StopBlock
                stop={stop}
                range={`${clock(block.startMinutes)} to ${clock(block.startMinutes + blockMinutes(block))}`}
                warnings={warningsOf(stop)}
                renderStop={renderStop}
              />
            </div>
          );
        })}
      </div>

      {withoutTime.length > 0 && (
        <section
          aria-label={`Without a time, Day ${day.dayNumber}`}
          className="sticky bottom-0 z-10 space-y-1 border-t border-slate-200 bg-white p-2"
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
  const config = getCategoryConfig(stop.place.category);
  const problems = warningTexts(warnings);
  const name = [stop.place.name, range, ...problems]
    .filter((part) => part !== null)
    .join(", ");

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
          aria-label={name}
          data-stop-id={stop.id}
          title={name}
          className={cn(
            "flex h-full w-full items-start gap-1 overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-xs leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1",
            range === null && "h-auto items-center py-1.5",
            config.bgColor,
            config.borderColor,
            config.textColor
          )}
        >
          <CategorySymbol
            type={config.iconType}
            aria-hidden
            className="mt-px h-3.5 w-3.5 shrink-0"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {stop.place.name}
            </span>
            {range && (
              <span className="block truncate opacity-80">
                {range.replace(" to ", "–")}
              </span>
            )}
          </span>
          {problems.length > 0 && (
            <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0" />
          )}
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

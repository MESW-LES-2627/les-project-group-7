"use client";

import * as React from "react";
import { DayPicker } from "react-day-picker";
import { enGB } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** The calendar of the app (shadcn Calendar): weeks start on Monday and dates read day, month, year. */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={enGB}
      weekStartsOn={1}
      showOutsideDays={showOutsideDays}
      className={cn("p-0", className)}
      classNames={{
        months: "relative flex flex-col",
        month: "space-y-3",
        month_caption: "flex h-8 items-center justify-center",
        caption_label: "text-sm font-semibold text-slate-900",
        nav: "absolute inset-x-0 top-0 flex h-8 items-center justify-between",
        button_previous:
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
        button_next:
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
        month_grid: "border-collapse",
        weekdays: "flex",
        weekday: "w-9 text-center text-xs font-medium text-slate-500",
        week: "mt-1 flex",
        day: "h-9 w-9 p-0 text-center text-sm",
        day_button:
          "inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
        selected:
          "[&>button]:bg-indigo-600 [&>button]:text-white [&>button:hover]:bg-indigo-700",
        // Indigo 700 is not remapped for an arrow variant like this one, so the dark theme gets its own light indigo.
        // The underline keeps "today" readable without the colour.
        today:
          "[&>button]:font-bold [&>button]:text-indigo-700 [&>button]:underline [&>button]:underline-offset-4 dark:[&>button]:text-indigo-300",
        outside: "[&>button]:text-slate-400",
        disabled: "[&>button]:opacity-40",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft aria-hidden className="h-4 w-4" />
          ) : (
            <ChevronRight aria-hidden className="h-4 w-4" />
          ),
      }}
      {...props}
    />
  );
}

export { Calendar };

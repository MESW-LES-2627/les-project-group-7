"use client";

import * as React from "react";
import { format, isValid, parse } from "date-fns";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const ISO = "yyyy-MM-dd";
/** What a person reads: day, month, year (the native input follows the language of the browser instead). */
const SHOWN = "dd/MM/yyyy";

interface DatePickerProps {
  /** The id of the button: the label of the field points at it, and `${id}-label` is the id that label needs. */
  id: string;
  /** Sent with the form, as a hidden input. */
  name: string;
  /** `yyyy-MM-dd`, or "" when there is no date. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/** A date field that shows dd/MM/yyyy and opens a calendar (shadcn date picker). The value stays yyyy-MM-dd. */
function DatePicker({
  id,
  name,
  value,
  onChange,
  disabled,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const parsed = value ? parse(value, ISO, new Date()) : undefined;
  const date = parsed && isValid(parsed) ? parsed : undefined;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-labelledby={`${id}-label ${id}`}
            aria-haspopup="dialog"
            className={cn(
              "shadow-xs flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-left text-sm text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-rose-500"
            )}
            {...aria}
          >
            {date ? (
              format(date, SHOWN)
            ) : (
              <span className="text-slate-500">dd/mm/yyyy</span>
            )}
            <CalendarDays aria-hidden className="h-4 w-4 shrink-0 opacity-60" />
          </button>
        </PopoverTrigger>
        <PopoverContent>
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={(next) => {
              if (!next) return;
              onChange(format(next, ISO));
              setOpen(false);
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      <input type="hidden" name={name} value={value} />
    </>
  );
}

export { DatePicker };

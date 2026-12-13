"use client";

import * as React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Radix does not allow an empty value on an item, so the empty choice has this one. */
const NONE = "--";
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
// shortcut: the list has steps of 5 minutes; a minute that is not one (a generated time) is kept while it is the value, upgrade to all 60 if people ask for 10:07
const MINUTE_STEP = 5;
const MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, i) =>
  String(i * MINUTE_STEP).padStart(2, "0")
);

interface TimePickerProps {
  /** The id of the hour field: the error message and the hint of the field point at it. */
  id: string;
  /** The id of the visible label: both selects are named by it, plus "hour" or "minute". */
  labelId: string;
  /** `HH:mm`, or "" when there is no time. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  /** `sm` for a list row. */
  size?: "default" | "sm";
  className?: string;
}

/**
 * A time field in 24 hours in every browser (#230): the native time input follows the language of
 * the browser and shows AM or PM. Two selects, hour 00 to 23 and minute. The value stays `HH:mm`.
 * Choosing an hour sets the minute to 00; the minute waits until there is an hour. A minute that is
 * not a multiple of 5 (a time the generator made) is kept and shown. The shown text is given to
 * `SelectValue` as children: otherwise the server renders the field empty until the page loads.
 */
function TimePicker({
  id,
  labelId,
  value,
  onChange,
  disabled,
  size,
  className,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: TimePickerProps) {
  const [hour = "", minute = ""] = value.split(":");
  const minutes =
    MINUTES.includes(minute) || !minute ? MINUTES : [...MINUTES, minute].sort();

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Select
        value={hour || NONE}
        onValueChange={(next) =>
          onChange(next === NONE ? "" : `${next}:${minute || "00"}`)
        }
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          size={size}
          aria-labelledby={`${labelId} ${id}-hour`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <SelectValue>{hour || NONE}</SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-60">
          <SelectItem value={NONE}>{NONE}</SelectItem>
          {HOURS.map((h) => (
            <SelectItem key={h} value={h}>
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span aria-hidden className="text-slate-400">
        :
      </span>
      <Select
        value={minute || NONE}
        onValueChange={(next) => onChange(`${hour}:${next}`)}
        disabled={disabled || !hour}
      >
        <SelectTrigger
          id={`${id}-minute`}
          size={size}
          aria-labelledby={`${labelId} ${id}-minute-name`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <SelectValue>{minute}</SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {minutes.map((m) => (
            <SelectItem key={m} value={m}>
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span id={`${id}-hour`} className="sr-only">
        hour
      </span>
      <span id={`${id}-minute-name`} className="sr-only">
        minute
      </span>
    </div>
  );
}

export { TimePicker };

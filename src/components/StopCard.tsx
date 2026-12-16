"use client";

import {
  ExternalLink,
  MapPin,
  Star,
  Trash2,
  X,
  type ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TimePicker } from "@/components/ui/time-picker";
import { getCategoryConfig } from "@/domain/catalog/categories";
import {
  formatAverageRating,
  formatReviewCount,
} from "@/domain/catalog/place-details";
import {
  walkingEstimateLabel,
  type EditorStop,
  type MoveBody,
  type moveOption,
  type StopMove,
} from "@/domain/itinerary/itinerary-editor";
import { stopWarnings } from "@/domain/itinerary/stop-warnings";
import { formatPriceLevel, isPriceLevel } from "@/domain/reviews/rating";
import type { PlaceItem } from "@/types/place";

interface StopCardProps {
  stop: EditorStop;
  /** The number of the stop in its day, as its pin on the map shows it (the order of the timetable). */
  number: number;
  walkingMinutes: number | null;
  visitDate: string;
  dayStart: string | null;
  dayEnd: string | null;
  timeSaving: boolean;
  moves: {
    move: StopMove;
    label: string;
    Icon: typeof ChevronUp;
    option: ReturnType<typeof moveOption>;
  }[];
  onMove: (body: MoveBody, label: string) => void;
  timeValue: string;
  onTimeChange: (value: string) => void;
  onTimeSave: () => void;
  onTimeClear: () => void;
  onRemove: () => void;
  onNearby: () => void;
  // The catalog place of the stop; a place found on OpenStreetMap is not there, so it has no rating or page.
  catalogPlace?: PlaceItem;
}

export default function StopCard({
  stop,
  number,
  walkingMinutes,
  visitDate,
  dayStart,
  dayEnd,
  timeSaving,
  moves,
  onMove,
  timeValue,
  onTimeChange,
  onTimeSave,
  onTimeClear,
  onRemove,
  onNearby,
  catalogPlace,
}: StopCardProps) {
  const config = getCategoryConfig(stop.place.category);
  const timeId = `stop-time-${stop.id}`;
  const { opening, outsidePersonalHours } = stopWarnings(
    stop,
    visitDate,
    dayStart,
    dayEnd
  );

  return (
    <div className="space-y-2">
      {walkingMinutes !== null && (
        <p className="text-xs text-slate-600">
          <span aria-hidden="true">
            {walkingEstimateLabel(walkingMinutes).visible}
          </span>
          <span className="sr-only">
            {walkingEstimateLabel(walkingMinutes).spoken}
          </span>
        </p>
      )}
      <div className="flex w-44 items-start gap-1">
        <label id={`${timeId}-label`} htmlFor={timeId} className="sr-only">
          Visit time of {stop.place.name}
        </label>
        <div className="min-w-0 flex-1">
          <TimeField
            id={timeId}
            value={timeValue}
            changed={timeValue !== (stop.visitTime ?? "")}
            disabled={timeSaving}
            onChange={onTimeChange}
            onSave={onTimeSave}
          />
        </div>
        {/* The slot is always there, so the times line up whether a stop has one or not */}
        <div className="flex h-8 w-5 shrink-0 items-center justify-center">
          {timeValue !== "" && (
            <button
              type="button"
              onClick={onTimeClear}
              // Keeps the focus in the time field, so its blur-save does not swallow the click
              onMouseDown={(event) => event.preventDefault()}
              disabled={timeSaving}
              title="Remove the time"
              aria-label={`Remove the time of ${stop.place.name}`}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50"
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-start gap-2">
          <span
            aria-hidden
            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600"
          >
            {number}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={stop.place.name}>
              {stop.place.name}
            </p>
            <p className="truncate text-xs text-slate-600">
              <span className={config.textColor}>{config.label}</span>
              {stop.place.address && ` · ${stop.place.address}`}
            </p>

            <p className="mt-1 text-xs text-slate-600">
              {isPriceLevel(stop.place.priceLevel)
                ? `Price: ${formatPriceLevel(stop.place.priceLevel)}`
                : "Price unknown"}
            </p>

            {opening === "outside" && (
              <p role="status" className="mt-1 text-xs text-amber-700">
                Warning: visit is outside the place&apos;s opening hours.
              </p>
            )}

            {opening === "unknown" && (
              <p className="mt-1 text-xs text-slate-500">
                Opening hours unknown.
              </p>
            )}

            {outsidePersonalHours && (
              <p role="status" className="mt-1 text-xs text-amber-700">
                Warning: visit is outside your preferred daily hours.
              </p>
            )}

            {catalogPlace && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Star
                    aria-hidden
                    className="h-3 w-3 fill-amber-500 text-amber-500"
                  />
                  {formatAverageRating(catalogPlace.averageRating)} ·{" "}
                  {formatReviewCount(catalogPlace.reviewCount)}
                </span>
                <a
                  href={`/places/${catalogPlace.id}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Details and reviews of ${stop.place.name} (opens in a new tab)`}
                  className="ml-auto inline-flex items-center gap-0.5 rounded text-indigo-600 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                >
                  Details
                  <ExternalLink aria-hidden className="h-3 w-3" />
                </a>
              </p>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
          <div className="flex gap-0.5">
            {moves.map(({ move, label, Icon, option }) => {
              const unavailable = !option.available;
              const reason = option.available ? null : option.reason;
              const reasonId = `move-reason-${stop.id}-${move}`;

              return (
                <Button
                  key={move}
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 px-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  aria-label={`${label}: ${stop.place.name}`}
                  title={reason ?? label}
                  // aria-disabled, not disabled: the button keeps the focus while the change is saved and
                  // when the stop reaches the end of its day, and the reason can be read
                  aria-disabled={unavailable}
                  aria-describedby={reason ? reasonId : undefined}
                  onClick={() => {
                    if (!unavailable && option.available)
                      onMove(option.body, label);
                  }}
                >
                  <Icon />
                  {reason && (
                    <span id={reasonId} className="sr-only">
                      {reason}
                    </span>
                  )}
                </Button>
              );
            })}
          </div>

          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs [@media(pointer:coarse)]:h-11"
              aria-label={`Nearby places for ${stop.place.name}`}
              onClick={onNearby}
            >
              <MapPin />
              Nearby
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 px-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              aria-label={`Remove ${stop.place.name}`}
              title="Remove"
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TimeFieldProps {
  id: string;
  value: string;
  changed: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
}

/**
 * The time of a stop. A choice only changes the draft; the time is saved when the focus leaves the
 * field, so a half-finished time (the hour chosen, the minute not yet) is never sent. The list of a
 * select is drawn outside the field: moving into it does not count as leaving.
 */
function TimeField({
  id,
  value,
  changed,
  disabled,
  onChange,
  onSave,
}: TimeFieldProps) {
  return (
    <div
      onBlur={(event) => {
        const next = event.relatedTarget as HTMLElement | null;
        if (event.currentTarget.contains(next)) return;
        // Only the list of one of its own selects: the trigger names its list with aria-controls
        const list = next?.closest('[role="listbox"]');
        const ownLists = Array.from(
          event.currentTarget.querySelectorAll("[aria-controls]")
        ).map((trigger) => trigger.getAttribute("aria-controls"));
        if (list && ownLists.includes(list.id)) return;
        if (changed) onSave();
      }}
    >
      <TimePicker
        id={id}
        labelId={`${id}-label`}
        value={value}
        onChange={onChange}
        disabled={disabled}
        size="sm"
        className="w-full"
      />
    </div>
  );
}

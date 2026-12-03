"use client";

import { Fragment, useId, useState, type FormEvent } from "react";
import { CircleCheck, Loader2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BUDGET_LEVELS,
  validateItinerarySettings,
  type ItinerarySettings,
  type SettingsField,
} from "@/domain/itinerary/itinerary-settings";
import { saveItinerarySettings } from "@/lib/itinerary-settings";

interface ItinerarySettingsBoxProps {
  tripId: string;
  settings: ItinerarySettings;
  onSaved: (settings: ItinerarySettings) => void;
}

type Values = Record<SettingsField, string>;
type HourField = "dayStart" | "dayEnd";
type Errors = Partial<Record<SettingsField, string>>;

const HOUR_FIELDS = [
  { field: "dayStart", label: "Day start" },
  { field: "dayEnd", label: "Day end" },
] as const;

const NOTHING_INCOMPLETE: Record<HourField, boolean> = {
  dayStart: false,
  dayEnd: false,
};

/** A time input the browser cannot read yet (for example 09:--) has the value "". */
export const INCOMPLETE_TIME_ERROR = "Finish the time, like 09:30, or clear it";

function toValues(settings: ItinerarySettings): Values {
  return {
    budgetLevel: settings.budgetLevel ?? "",
    dayStart: settings.dayStart ?? "",
    dayEnd: settings.dayEnd ?? "",
  };
}

/** The saved hour limits as the card shows them, e.g. "09:00–20:00" or "From 09:00". */
export function describeHours({ dayStart, dayEnd }: ItinerarySettings): string {
  if (dayStart && dayEnd) return `${dayStart}–${dayEnd}`;
  if (dayStart) return `From ${dayStart}`;
  if (dayEnd) return `Until ${dayEnd}`;
  return "Any time";
}

/**
 * The optional budget level and hour limits of an itinerary (US-E4-01, #145): a card with the saved
 * values, beside the price summary, and a dialog to change or clear them.
 */
export default function ItinerarySettingsBox({
  tripId,
  settings,
  onSaved,
}: ItinerarySettingsBoxProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>(() => toValues(settings));
  const [incomplete, setIncomplete] = useState(NOTHING_INCOMPLETE);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  // A half-typed time (09:--) is only in the input, not in the state: remount the inputs to drop it.
  const [hourInputsKey, setHourInputsKey] = useState(0);

  const saved = toValues(settings);
  const dirty =
    incomplete.dayStart ||
    incomplete.dayEnd ||
    (Object.keys(values) as SettingsField[]).some(
      (field) => values[field] !== saved[field]
    );
  const hasHours = Boolean(
    values.dayStart || values.dayEnd || incomplete.dayStart || incomplete.dayEnd
  );

  function handleOpen() {
    setValues(toValues(settings));
    setIncomplete(NOTHING_INCOMPLETE);
    setHourInputsKey((key) => key + 1);
    setErrors({});
    setFailure("");
    setJustSaved(false);
    setOpen(true);
  }

  // Escape, the backdrop, the X and Cancel close it the same way, but not while the request is in flight.
  function handleClose() {
    if (!saving) setOpen(false);
  }

  function change(next: Partial<Values>) {
    setValues((current) => ({ ...current, ...next }));
    setErrors({});
    setFailure("");
  }

  function changeHour(field: HourField, input: HTMLInputElement) {
    setIncomplete((current) => ({
      ...current,
      [field]: input.value === "" && input.validity?.badInput === true,
    }));
    change({ [field]: input.value });
  }

  function clearHours() {
    setIncomplete(NOTHING_INCOMPLETE);
    setHourInputsKey((key) => key + 1);
    change({ dayStart: "", dayEnd: "" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !dirty) return;

    setFailure("");
    const incompleteErrors: Errors = {};
    for (const { field } of HOUR_FIELDS) {
      if (incomplete[field]) incompleteErrors[field] = INCOMPLETE_TIME_ERROR;
    }
    const validated = validateItinerarySettings(values);
    if (!validated.ok || Object.keys(incompleteErrors).length > 0) {
      setErrors({
        ...(validated.ok ? {} : validated.errors),
        ...incompleteErrors,
      });
      return;
    }

    setErrors({});
    setSaving(true);
    const result = await saveItinerarySettings(tripId, validated.value);
    setSaving(false);

    // A failed save keeps the dialog and the draft, so the person can try again.
    if (!result.ok) {
      setFailure(result.message);
      return;
    }

    onSaved(result.settings);
    setJustSaved(true);
    setOpen(false);
  }

  const hourErrors = HOUR_FIELDS.filter(({ field }) => errors[field]);

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-2xl border border-slate-200 bg-white p-4"
    >
      {/* Laid out like the price summary beside it: a title and the saved values */}
      <div className="flex items-start justify-between gap-3">
        <h2 id={`${id}-title`} className="font-semibold text-slate-900">
          Limits
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={handleOpen}
          className="-my-1 h-8"
        >
          <SlidersHorizontal />
          Edit limits
        </Button>
      </div>

      <dl className="mt-3 flex flex-wrap gap-6 text-sm">
        <div>
          <dt className="text-slate-500">Budget level</dt>
          <dd className="text-lg font-semibold">
            {settings.budgetLevel ?? "No limit"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Day hours</dt>
          <dd className="text-lg font-semibold">{describeHours(settings)}</dd>
        </div>
      </dl>

      <p role="status" className="mt-3 text-sm text-slate-600 empty:hidden">
        {justSaved && (
          <span className="inline-flex items-center gap-1.5">
            <CircleCheck aria-hidden className="h-4 w-4 text-emerald-600" />
            Limits saved.
          </span>
        )}
      </p>

      <Dialog
        open={open}
        onOpenChange={(next) => (next ? handleOpen() : handleClose())}
      >
        <DialogContent
          aria-busy={saving}
          onClose={handleClose}
          className="p-5 sm:p-6"
        >
          <DialogHeader>
            <DialogTitle>Limits</DialogTitle>
            <DialogDescription id={`${id}-hint`} className="text-sm">
              All optional. They only warn you when the plan goes past them,
              they never block a stop.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} noValidate className="mt-5">
            <fieldset disabled={saving} className="min-w-0 space-y-5">
              <fieldset
                aria-describedby={
                  errors.budgetLevel ? `${id}-budget-error` : undefined
                }
              >
                <legend className="mb-2 text-sm font-medium text-slate-900">
                  Budget level
                </legend>
                <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-1.5 sm:flex sm:flex-wrap">
                  {["", ...BUDGET_LEVELS].map((level) => {
                    const pressed = values.budgetLevel === level;
                    return (
                      <Button
                        key={level || "none"}
                        type="button"
                        size="sm"
                        variant={pressed ? "default" : "outline"}
                        aria-pressed={pressed}
                        onClick={() => change({ budgetLevel: level })}
                        className="h-9 px-3 text-sm sm:min-w-12"
                      >
                        {level || "No limit"}
                      </Button>
                    );
                  })}
                </div>
                {errors.budgetLevel && (
                  <p
                    id={`${id}-budget-error`}
                    role="alert"
                    className="mt-1.5 text-sm text-red-600"
                  >
                    {errors.budgetLevel}
                  </p>
                )}
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm font-medium text-slate-900">
                  Day hours
                </legend>
                <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                  {/* Start and end stay together on one line; on a phone they share its width equally */}
                  <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:flex sm:w-auto">
                    {HOUR_FIELDS.map(({ field, label }, index) => {
                      const fieldId = `${id}-${field}`;
                      const error = errors[field];
                      return (
                        <Fragment key={`${field}-${hourInputsKey}`}>
                          {index === 1 && (
                            <span aria-hidden className="pb-2 text-slate-400">
                              –
                            </span>
                          )}
                          <div className="min-w-0 space-y-1">
                            <label
                              htmlFor={fieldId}
                              className="block text-xs text-slate-600"
                            >
                              {label}
                            </label>
                            <Input
                              id={fieldId}
                              type="time"
                              value={values[field]}
                              onChange={(event) =>
                                changeHour(field, event.currentTarget)
                              }
                              aria-invalid={Boolean(error)}
                              aria-describedby={
                                error ? `${fieldId}-error` : `${id}-hint`
                              }
                              className="w-full sm:w-32"
                            />
                          </div>
                        </Fragment>
                      );
                    })}
                  </div>
                  {hasHours && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearHours}
                      className="h-9 text-slate-600"
                    >
                      Clear hours
                    </Button>
                  )}
                </div>
                {hourErrors.map(({ field }) => (
                  <p
                    key={field}
                    id={`${id}-${field}-error`}
                    role="alert"
                    className="mt-1.5 text-sm text-red-600"
                  >
                    {errors[field]}
                  </p>
                ))}
              </fieldset>
            </fieldset>

            {failure && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {failure}
              </p>
            )}

            <DialogFooter className="mt-6 flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!dirty || saving}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save limits"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

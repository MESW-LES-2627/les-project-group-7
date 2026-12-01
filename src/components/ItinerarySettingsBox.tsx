"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

const HOUR_FIELDS = [
  { field: "dayStart", label: "Day start" },
  { field: "dayEnd", label: "Day end" },
] as const;

export default function ItinerarySettingsBox({
  tripId,
  settings,
  onSaved,
}: ItinerarySettingsBoxProps) {
  const id = useId();
  const [draft, setDraft] = useState<Record<SettingsField, string> | null>(
    null
  );
  const [errors, setErrors] = useState<Partial<Record<SettingsField, string>>>(
    {}
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const values = draft ?? {
    budgetLevel: settings.budgetLevel ?? "",
    dayStart: settings.dayStart ?? "",
    dayEnd: settings.dayEnd ?? "",
  };

  function change(field: SettingsField, value: string) {
    setDraft({ ...values, [field]: value });
    setErrors({});
    setFeedback(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setFeedback(null);
    const validated = validateItinerarySettings(values);
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    const result = await saveItinerarySettings(tripId, validated.value);
    setSaving(false);

    if (!result.ok) {
      setFeedback({ kind: "error", message: result.message });
      return;
    }

    onSaved(result.settings);
    setDraft(null);
    setFeedback({ kind: "success", message: "Limits saved." });
  }

  return (
    <details className="rounded-2xl border border-slate-200 bg-white">
      <summary className="cursor-pointer rounded-2xl px-4 py-3 font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
        Limits
      </summary>
      <form onSubmit={submit} aria-busy={saving} className="px-4 pb-4">
        <p id={`${id}-hint`} className="mb-3 text-sm text-slate-600">
          Use 24-hour time (HH:mm). Leave a field empty to clear its limit.
        </p>
        <fieldset disabled={saving} aria-describedby={`${id}-hint`}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor={`${id}-budget`}>Budget level</Label>
              <select
                id={`${id}-budget`}
                value={values.budgetLevel}
                onChange={(event) => change("budgetLevel", event.target.value)}
                aria-invalid={Boolean(errors.budgetLevel)}
                aria-describedby={
                  errors.budgetLevel ? `${id}-budget-error` : undefined
                }
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
              >
                <option value="">No budget limit</option>
                {BUDGET_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
              {errors.budgetLevel && (
                <p
                  id={`${id}-budget-error`}
                  role="alert"
                  className="text-sm text-red-600"
                >
                  {errors.budgetLevel}
                </p>
              )}
            </div>

            {HOUR_FIELDS.map(({ field, label }) => {
              const fieldId = `${id}-${field}`;
              const error = errors[field];

              return (
                <div key={field} className="space-y-1">
                  <Label htmlFor={fieldId}>{label}</Label>
                  <Input
                    id={fieldId}
                    type="text"
                    placeholder="HH:mm"
                    autoComplete="off"
                    value={values[field]}
                    onChange={(event) => change(field, event.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${fieldId}-error` : `${id}-hint`}
                  />
                  {error && (
                    <p
                      id={`${fieldId}-error`}
                      role="alert"
                      className="text-sm text-red-600"
                    >
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm">
              {saving ? "Saving limits…" : "Save limits"}
            </Button>
            {feedback && (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={
                  feedback.kind === "error"
                    ? "text-sm text-red-600"
                    : "text-sm text-slate-600"
                }
              >
                {feedback.message}
              </p>
            )}
          </div>
        </fieldset>
      </form>
    </details>
  );
}

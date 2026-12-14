"use client";

import { useId, useState, type FormEvent } from "react";
import { Loader2, Sparkles } from "lucide-react";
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
import { CATEGORY_CONFIGS } from "@/domain/catalog/categories";
import {
  DEFAULT_DAY_END,
  DEFAULT_DAY_START,
  GENERATION_TYPES,
  validateGenerationInput,
  type GenerationField,
} from "@/domain/itinerary/generation-input";
import type { EditorStop } from "@/domain/itinerary/itinerary-editor";
import {
  BUDGET_LEVELS,
  type ItinerarySettings,
} from "@/domain/itinerary/itinerary-settings";
import { requestGeneration } from "@/lib/request-generation";
import type { PlaceCategory } from "@prisma/client";

interface GeneratePanelProps {
  tripId: string;
  /** How many stops the trip has now: if there are some, the person is asked before they are replaced. */
  stopCount: number;
  /** The trip is busy saving something else. */
  disabled?: boolean;
  onGenerated: (result: {
    stops: EditorStop[];
    settings: ItinerarySettings;
    leftOut: { id: string; name: string }[];
  }) => void;
}

type Errors = Partial<Record<GenerationField, string>>;

/**
 * The "Generate itinerary" button and its panel (US-E8-01, #76): the budget level (no default, so the
 * button stays off until one is chosen, AC10), the hour limits (09:00 and 22:00 to start with) and the
 * types of place (all chosen to start with). A trip that already has stops asks first, in the same
 * dialog, whether to replace them (AC9). A wrong hour or no type shows an error and generates nothing
 * (AC11): the server checks the same rules.
 */
export default function GeneratePanel({
  tripId,
  stopCount,
  disabled = false,
  onGenerated,
}: GeneratePanelProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [budgetLevel, setBudgetLevel] = useState("");
  const [dayStart, setDayStart] = useState(DEFAULT_DAY_START);
  const [dayEnd, setDayEnd] = useState(DEFAULT_DAY_END);
  const [types, setTypes] = useState<PlaceCategory[]>([...GENERATION_TYPES]);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [generating, setGenerating] = useState(false);
  // The number of stops that would be replaced, while the person is asked to confirm
  const [confirming, setConfirming] = useState<number | null>(null);

  function handleOpen() {
    setBudgetLevel("");
    setDayStart(DEFAULT_DAY_START);
    setDayEnd(DEFAULT_DAY_END);
    setTypes([...GENERATION_TYPES]);
    setErrors({});
    setFailure("");
    setConfirming(null);
    setOpen(true);
  }

  function handleClose() {
    if (!generating) setOpen(false);
  }

  function edit(change: () => void) {
    change();
    setErrors({});
    setFailure("");
  }

  function toggleType(type: PlaceCategory) {
    edit(() =>
      setTypes((current) =>
        current.includes(type)
          ? current.filter((item) => item !== type)
          : GENERATION_TYPES.filter(
              (item) => item === type || current.includes(item)
            )
      )
    );
  }

  const checked = validateGenerationInput({
    budgetLevel,
    dayStart,
    dayEnd,
    types,
  });

  async function send(replace: boolean) {
    if (!checked.ok) return;

    setGenerating(true);
    setFailure("");
    const result = await requestGeneration(tripId, checked.value, replace);
    setGenerating(false);

    if (result.ok) {
      setOpen(false);
      onGenerated({
        stops: result.stops,
        settings: result.settings,
        leftOut: result.leftOut,
      });
      return;
    }

    if (result.kind === "has-stops") {
      setConfirming(result.stopCount);
      return;
    }

    setConfirming(null);
    setErrors(result.errors);
    setFailure(Object.keys(result.errors).length > 0 ? "" : result.message);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generating || budgetLevel === "") return;

    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }

    setErrors({});
    if (stopCount > 0) {
      setConfirming(stopCount);
      return;
    }

    void send(false);
  }

  const hourErrors = (["dayStart", "dayEnd"] as const).filter(
    (field) => errors[field]
  );

  return (
    <>
      <Button
        onClick={handleOpen}
        onMouseDown={(event) => event.preventDefault()}
        disabled={disabled}
        variant="outline"
      >
        <Sparkles />
        Generate itinerary
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => (next ? handleOpen() : handleClose())}
      >
        <DialogContent
          aria-busy={generating}
          onClose={handleClose}
          className="p-5 sm:p-6"
        >
          {confirming !== null ? (
            <>
              <DialogHeader>
                <DialogTitle>Replace the stops of this trip?</DialogTitle>
                <DialogDescription className="text-sm">
                  {confirming === 1
                    ? "This trip has 1 stop."
                    : `This trip has ${confirming} stops.`}{" "}
                  Generating a new itinerary replaces them, and they cannot be
                  brought back.
                </DialogDescription>
              </DialogHeader>

              {failure && (
                <p role="alert" className="mt-4 text-sm text-red-600">
                  {failure}
                </p>
              )}

              <DialogFooter className="mt-6 flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirming(null)}
                  disabled={generating}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void send(true)}
                  disabled={generating}
                >
                  {generating ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Generating…
                    </>
                  ) : (
                    "Replace and generate"
                  )}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Generate itinerary</DialogTitle>
                <DialogDescription id={`${id}-hint`} className="text-sm">
                  Every day gets stops from the best rated places of the types
                  you choose, inside your day hours. Your wishlist places of
                  those types come first. Any that fits no day is listed after
                  the generation.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={submit} noValidate className="mt-5">
                <fieldset disabled={generating} className="min-w-0 space-y-5">
                  <fieldset
                    aria-describedby={
                      errors.budgetLevel ? `${id}-budget-error` : undefined
                    }
                  >
                    <legend className="mb-2 text-sm font-medium text-slate-900">
                      Budget level
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {BUDGET_LEVELS.map((level) => {
                        const pressed = budgetLevel === level;
                        return (
                          <Button
                            key={level}
                            type="button"
                            size="sm"
                            variant={pressed ? "default" : "outline"}
                            aria-pressed={pressed}
                            onClick={() => edit(() => setBudgetLevel(level))}
                            className="h-9 min-w-12 px-3 text-sm"
                          >
                            {level}
                          </Button>
                        );
                      })}
                    </div>
                    {errors.budgetLevel ? (
                      <p
                        id={`${id}-budget-error`}
                        role="alert"
                        className="mt-1.5 text-sm text-red-600"
                      >
                        {errors.budgetLevel}
                      </p>
                    ) : (
                      budgetLevel === "" && (
                        <p className="mt-1.5 text-xs text-slate-500">
                          Choose a level to generate.
                        </p>
                      )
                    )}
                  </fieldset>

                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-slate-900">
                      Day hours
                    </legend>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:flex">
                      {(
                        [
                          ["dayStart", "Day start", dayStart, setDayStart],
                          ["dayEnd", "Day end", dayEnd, setDayEnd],
                        ] as const
                      ).map(([field, label, value, setValue], index) => (
                        <div key={field} className="contents">
                          {index === 1 && (
                            <span aria-hidden className="pb-2 text-slate-400">
                              –
                            </span>
                          )}
                          <div className="min-w-0 space-y-1">
                            <label
                              htmlFor={`${id}-${field}`}
                              className="block text-xs text-slate-600"
                            >
                              {label}
                            </label>
                            <Input
                              id={`${id}-${field}`}
                              type="time"
                              value={value}
                              onChange={(event) =>
                                edit(() => setValue(event.currentTarget.value))
                              }
                              aria-invalid={Boolean(errors[field])}
                              aria-describedby={
                                errors[field]
                                  ? `${id}-${field}-error`
                                  : `${id}-hint`
                              }
                              className="w-full sm:w-32"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    {hourErrors.map((field) => (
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

                  <fieldset
                    aria-describedby={
                      errors.types ? `${id}-types-error` : undefined
                    }
                  >
                    <legend className="mb-2 text-sm font-medium text-slate-900">
                      Types of place
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {GENERATION_TYPES.map((type) => {
                        const pressed = types.includes(type);
                        return (
                          <Button
                            key={type}
                            type="button"
                            size="sm"
                            variant={pressed ? "default" : "outline"}
                            aria-pressed={pressed}
                            onClick={() => toggleType(type)}
                            className="h-8 px-3 text-sm"
                          >
                            {CATEGORY_CONFIGS[type].label}
                          </Button>
                        );
                      })}
                    </div>
                    {errors.types && (
                      <p
                        id={`${id}-types-error`}
                        role="alert"
                        className="mt-1.5 text-sm text-red-600"
                      >
                        {errors.types}
                      </p>
                    )}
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
                    disabled={generating}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={budgetLevel === "" || generating}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="animate-spin" />
                        Generating…
                      </>
                    ) : (
                      "Generate"
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

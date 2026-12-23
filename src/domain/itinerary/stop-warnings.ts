import { defaultDurationMinutes } from "./duration";
import { isOutsideHourLimits } from "./hour-limits";
import { openingStatus, type OpeningStatus } from "@/domain/osm/opening-hours";
import type { EditorStop } from "./itinerary-editor";

/** What the planner says about the visit of a stop, from its start to its end (#67, #252): the place's hours and the personal hours. */
export interface StopWarnings {
  opening: OpeningStatus | null;
  outsidePersonalHours: boolean;
}

/** `visitDate` is the date of the day of the stop "YYYY-MM-DD"; the limits are the ones of the itinerary, null when not set. */
export function stopWarnings(
  stop: EditorStop,
  visitDate: string,
  dayStart: string | null,
  dayEnd: string | null
): StopWarnings {
  const durationMinutes =
    stop.durationMinutes ?? defaultDurationMinutes(stop.place.category);

  return {
    opening: stop.visitTime
      ? openingStatus(
          stop.place.openingHours,
          new Date(`${visitDate}T00:00:00Z`),
          stop.visitTime,
          durationMinutes
        )
      : null,
    outsidePersonalHours: isOutsideHourLimits(
      dayStart,
      dayEnd,
      stop.visitTime,
      durationMinutes
    ),
  };
}

import { isOutsideHourLimits } from "./hour-limits";
import { openingStatus, type OpeningStatus } from "@/domain/osm/opening-hours";
import type { EditorStop } from "./itinerary-editor";

/** What the planner says about the visit time of a stop (#67): the place's hours and the personal hours. */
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
  return {
    opening: stop.visitTime
      ? openingStatus(
          stop.place.openingHours,
          new Date(`${visitDate}T00:00:00Z`),
          stop.visitTime
        )
      : null,
    outsidePersonalHours: isOutsideHourLimits(dayStart, dayEnd, stop.visitTime),
  };
}

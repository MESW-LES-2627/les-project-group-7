import Link from "next/link";
import { CalendarPlus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ExportTripLinksProps {
  tripId: string;
  /** How many stops have no visit time: the calendar file leaves them out. */
  untimedStops: number;
}

/** The two ways to take an itinerary out of the app (US-S16-01, #101): a calendar file and a printable page. */
export default function ExportTripLinks({
  tripId,
  untimedStops,
}: ExportTripLinksProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a
            href={`/api/trips/${tripId}/export`}
            download
            aria-describedby={untimedStops > 0 ? "untimed-note" : undefined}
          >
            <CalendarPlus aria-hidden />
            Add to calendar
          </a>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/trips/${tripId}/print`}>
            <Printer aria-hidden />
            Print or PDF
          </Link>
        </Button>
      </div>
      {untimedStops > 0 && (
        <p id="untimed-note" className="text-xs text-slate-600">
          {untimedStops === 1
            ? "1 stop has no time and is not in the calendar file."
            : `${untimedStops} stops have no time and are not in the calendar file.`}
        </p>
      )}
    </div>
  );
}

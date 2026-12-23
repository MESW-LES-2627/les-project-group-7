import { Ticket } from "lucide-react";
import { parseCharge } from "@/domain/osm/osm";

/**
 * The ticket price of a place (US-S11-01, #202): the `charge` tag of OpenStreetMap, as it is written. The place
 * page, the popup of the map and the dialog of the reviews show it the same way. Nothing when the tag cannot
 * be read. Where it shows, it takes the place of the `€` level, which could contradict it ("Free" next to "4 EUR").
 */
export default function TicketPrice({
  charge,
  className = "",
}: {
  charge: string | null | undefined;
  className?: string;
}) {
  const prices = parseCharge(charge);
  if (!prices) return null;

  return (
    <div
      className={`flex items-start gap-1.5 text-sm text-slate-600 ${className}`}
    >
      <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <span>Ticket price: {prices.join(" · ")}</span>
    </div>
  );
}

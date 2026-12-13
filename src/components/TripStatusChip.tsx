import type { TripStatus } from "@/domain/trips/trip-labels";
import { Badge } from "@/components/ui/badge";

const CHIP: Record<
  TripStatus,
  { label: string; variant: "success" | "outline" } | null
> = {
  now: { label: "Now", variant: "success" },
  upcoming: { label: "Upcoming", variant: "outline" },
  // Past trips sit under their own heading in the list, so a chip would only repeat it.
  past: null,
};

export default function TripStatusChip({ status }: { status: TripStatus }) {
  const chip = CHIP[status];
  if (!chip) return null;
  return (
    <Badge variant={chip.variant} className="shrink-0 rounded-full">
      {chip.label}
    </Badge>
  );
}

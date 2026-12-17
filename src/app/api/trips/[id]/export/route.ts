import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { buildIcs } from "@/domain/itinerary/export-ics";
import { formatDateOnly } from "@/domain/trips/trip-days";
import { exportFileName } from "@/domain/itinerary/export-file-name";
import { listStops, stopsFailure, tripNotFound } from "@/lib/trip-stops";

/**
 * GET /api/trips/[id]/export (US-S16-01, #101)
 *
 * The itinerary of a trip as a calendar file (`.ics`) with one event for each stop that has a visit
 * time; the stops without a time are left out. The browser downloads it. Needs a logged-in user
 * (401 without one) and a trip that is the user's (404 for a missing trip or another user's).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await params;

    const trip = await prisma.trip.findFirst({
      where: { id, userId: guard.user.id },
      select: {
        id: true,
        name: true,
        city: { select: { name: true } },
        days: { select: { id: true, date: true } },
        itinerary: { select: { id: true } },
      },
    });
    if (!trip?.itinerary) {
      return tripNotFound();
    }

    const stops = await listStops(prisma, trip.itinerary.id);
    const { ics } = buildIcs({
      trip: { id: trip.id, name: trip.name, cityName: trip.city.name },
      days: trip.days.map((day) => ({
        id: day.id,
        date: formatDateOnly(day.date),
      })),
      stops,
      now: new Date(),
    });

    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName(trip.name)}.ics"`,
      },
    });
  } catch (error) {
    return stopsFailure(error, "export the itinerary");
  }
}

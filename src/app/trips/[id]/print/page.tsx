import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { listStops } from "@/lib/trip-stops";
import { defaultDurationMinutes } from "@/domain/itinerary/duration";
import { formatDuration } from "@/domain/itinerary/format-duration";
import { formatDateOnly } from "@/domain/trips/trip-days";
import {
  formatDayLabel,
  formatTripDateRange,
} from "@/domain/trips/trip-labels";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

/**
 * The itinerary of a trip as a page made to be printed (US-S16-01, #101): the days, the stops in
 * order, their times and durations. "Save as PDF" in the print dialog turns it into the PDF, so no
 * library is needed. The header and the footer of the site are hidden when printing.
 */
export default async function PrintTripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const { id } = await params;
  const trip = await prisma.trip.findFirst({
    where: { id, userId: session.user.id },
    select: {
      id: true,
      name: true,
      startDate: true,
      endDate: true,
      city: { select: { name: true, country: true } },
      days: { select: { id: true, dayNumber: true, date: true } },
      itinerary: { select: { id: true } },
    },
  });
  if (!trip?.itinerary) notFound();

  const stops = await listStops(prisma, trip.itinerary.id);
  const days = [...trip.days].sort((a, b) => a.dayNumber - b.dayNumber);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 print:max-w-none print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link
          href={`/trips/${trip.id}`}
          className="inline-flex items-center gap-1 rounded py-1 text-sm text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back to the trip
        </Link>
        <PrintButton />
      </div>

      <h1 className="text-2xl font-bold">{trip.name}</h1>
      <p className="mb-6 text-sm text-slate-600">
        {trip.city.name}, {trip.city.country} ·{" "}
        {formatTripDateRange(
          formatDateOnly(trip.startDate),
          formatDateOnly(trip.endDate)
        )}
      </p>

      {days.map((day) => {
        const dayStops = stops.filter((stop) => stop.dayId === day.id);

        return (
          <section key={day.id} className="mb-6">
            <h2 className="mb-2 break-after-avoid border-b border-slate-300 pb-1 text-lg font-semibold">
              {formatDayLabel(day.dayNumber, formatDateOnly(day.date))}
            </h2>

            {dayStops.length === 0 ? (
              <p className="text-sm text-slate-600">Nothing planned.</p>
            ) : (
              <ol className="space-y-2">
                {dayStops.map((stop) => (
                  <li
                    key={stop.id}
                    className="flex break-inside-avoid gap-4 text-sm"
                  >
                    <span className="w-24 shrink-0 font-medium tabular-nums">
                      {stop.visitTime ?? "No time"}
                    </span>
                    <span>
                      <span className="font-medium">{stop.place.name}</span>
                      <span className="text-slate-600">
                        {" · "}
                        {formatDuration(
                          stop.durationMinutes ??
                            defaultDurationMinutes(stop.place.category)
                        )}
                      </span>
                      <span className="block text-slate-600">
                        {stop.place.address}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </main>
  );
}

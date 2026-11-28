import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { MapPin, Calendar } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  formatDateOnly,
  startOfTodayInTimeZone,
} from "@/domain/trips/trip-days";
import {
  formatTripDateRange,
  formatTripDuration,
  tripStatus,
  type TripStatus,
} from "@/domain/trips/trip-labels";
import CreateTripDialog from "@/components/CreateTripDialog";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

/**
 * My Trips page (US-E1-01, AC6, #9).
 *
 * Displays all trips planned by the authenticated user.
 * Other users' trips are never visible. Redirects to /login when unauthenticated.
 */
export default async function MyTripsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const [trips, dbCities] = await Promise.all([
    prisma.trip.findMany({
      where: { userId: session.user.id },
      include: {
        city: {
          select: { id: true, name: true, country: true, timezone: true },
        },
        days: { select: { id: true } },
      },
      orderBy: { startDate: "desc" },
    }),
    prisma.city.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, country: true },
    }),
  ]);

  const withStatus = trips.map((trip) => ({
    trip,
    status: tripStatus(
      formatDateOnly(trip.startDate),
      formatDateOnly(trip.endDate),
      formatDateOnly(startOfTodayInTimeZone(new Date(), trip.city.timezone))
    ),
  }));
  const groups = [
    {
      title: "Upcoming",
      // Soonest first: the next trip is the one to open.
      items: withStatus
        .filter((t) => t.status !== "past")
        .sort(
          (a, b) => a.trip.startDate.getTime() - b.trip.startDate.getTime()
        ),
    },
    { title: "Past", items: withStatus.filter((t) => t.status === "past") },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My trips
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pick a trip to view its itinerary and places.
          </p>
        </div>
        {/* One button at a time: with no trips it moves into the empty card. */}
        {trips.length > 0 && (
          <CreateTripDialog cities={dbCities} loggedIn={true} />
        )}
      </div>

      {trips.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <h2 className="text-lg font-medium text-slate-900">No trips yet</h2>
          <p className="mx-auto mb-6 mt-1 max-w-md text-sm text-slate-500">
            Pick a city and dates, then add places day by day.
          </p>
          <CreateTripDialog cities={dbCities} loggedIn={true} />
        </div>
      ) : (
        <div className="space-y-10">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`trips-${group.title}`}>
              <h2
                id={`trips-${group.title}`}
                className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500"
              >
                {group.title}
              </h2>
              <ul
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                role="list"
              >
                {group.items.map(({ trip, status }) => (
                  <li key={trip.id} className="min-w-0">
                    <Link
                      href={`/trips/${trip.id}`}
                      className="group block rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-slate-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="break-words text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          {trip.name}
                        </h3>
                        <StatusChip status={status} />
                      </div>
                      <div className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
                        <MapPin
                          className="h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <span>
                          {trip.city.name}, {trip.city.country}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <Calendar
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>
                            {formatTripDateRange(
                              formatDateOnly(trip.startDate),
                              formatDateOnly(trip.endDate)
                            )}
                          </span>
                        </div>
                        <span className="font-medium text-slate-600">
                          {formatTripDuration(trip.days.length)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

const CHIP: Record<
  TripStatus,
  { label: string; variant: "success" | "outline" } | null
> = {
  now: { label: "Now", variant: "success" },
  upcoming: { label: "Upcoming", variant: "outline" },
  // Past trips sit under their own heading, so a chip would only repeat it.
  past: null,
};

function StatusChip({ status }: { status: TripStatus }) {
  const chip = CHIP[status];
  if (!chip) return null;
  return (
    <Badge variant={chip.variant} className="shrink-0 rounded-full">
      {chip.label}
    </Badge>
  );
}

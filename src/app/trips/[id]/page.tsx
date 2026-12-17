import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { toTripResponse } from "@/domain/trips/trip-response";
import { toStopResponse } from "@/domain/itinerary/stop-response";
import { listStops } from "@/lib/trip-stops";
import {
  formatDateOnly,
  startOfTodayInTimeZone,
} from "@/domain/trips/trip-days";
import {
  formatTripDateRange,
  formatTripDuration,
  tripStatus,
} from "@/domain/trips/trip-labels";
import TripStatusChip from "@/components/TripStatusChip";
import DeleteTripDialog from "@/components/DeleteTripDialog";
import EditTripDialog from "@/components/EditTripDialog";
import SavedPlacesProvider from "@/components/SavedPlacesProvider";
import ItineraryEditor from "@/components/ItineraryEditor";
import ExportTripLinks from "@/components/ExportTripLinks";

export const dynamic = "force-dynamic";

interface TripPageProps {
  params: Promise<{ id: string }>;
}

export default async function TripPage({ params }: TripPageProps) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const { id } = await params;
  // A trip of someone else is a 404, the same as a missing one, so nothing leaks.
  const record = await prisma.trip.findFirst({
    where: { id, userId: session.user.id },
    include: {
      days: true,
      itinerary: true,
      city: { select: { name: true, country: true, timezone: true } },
    },
  });
  // A trip is always created with its itinerary; the check also narrows the optional relation.
  const itinerary = record?.itinerary;
  if (!record || !itinerary) notFound();

  const trip = toTripResponse({ ...record, itinerary });
  // Same wording as the list of trips, with the status taken in the time zone of the city.
  const status = tripStatus(
    trip.startDate,
    trip.endDate,
    formatDateOnly(startOfTodayInTimeZone(new Date(), record.city.timezone))
  );

  const [stops, cityPlaces] = await Promise.all([
    listStops(prisma, itinerary.id),
    prisma.place.findMany({
      where: { cityId: record.cityId },
      select: {
        id: true,
        osmId: true,
        name: true,
        category: true,
        address: true,
        latitude: true,
        longitude: true,
        priceLevel: true,
        averageRating: true,
        reviewCount: true,
      },
      orderBy: [
        { averageRating: { sort: "desc", nulls: "last" } },
        { name: "asc" },
      ],
    }),
  ]);

  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/trips"
        className="mb-3 inline-flex items-center gap-1 rounded py-1 text-sm text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Back to My trips
      </Link>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="break-words text-2xl font-bold">{trip.name}</h1>
            <TripStatusChip status={status} />
          </div>
          <p className="text-sm text-slate-600">
            {record.city.name}, {record.city.country} ·{" "}
            {formatTripDateRange(trip.startDate, trip.endDate)} ·{" "}
            {formatTripDuration(trip.days.length)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <EditTripDialog
            tripId={trip.id}
            name={trip.name}
            startDate={trip.startDate}
            endDate={trip.endDate}
          />
          <DeleteTripDialog tripId={trip.id} tripName={trip.name} />
        </div>
      </div>

      <div className="mb-4">
        <ExportTripLinks
          tripId={trip.id}
          untimedStops={stops.filter((stop) => stop.visitTime === null).length}
        />
      </div>

      <SavedPlacesProvider loggedIn>
        <ItineraryEditor
          key={trip.id}
          tripId={trip.id}
          cityName={record.city.name}
          days={trip.days}
          initialStops={stops.map(toStopResponse)}
          cityPlaces={cityPlaces}
          budgetLevel={itinerary.budgetLevel}
          dayStart={itinerary.dayStart}
          dayEnd={itinerary.dayEnd}
        />
      </SavedPlacesProvider>
    </main>
  );
}

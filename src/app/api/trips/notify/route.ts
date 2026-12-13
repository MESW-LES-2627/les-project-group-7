import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { sendTripListEmail } from "@/lib/trip-email";
import { consumeNotifyAttempt } from "@/lib/notify-rate-limit";

/**
 * POST /api/trips/notify
 *
 * Emails all of the authenticated user's My Trips to their logged-in e-mail address.
 * Never accepts a target e-mail or userId from the request body: both come from the session.
 */
export async function POST(request: Request) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  const email = guard.user.email?.trim();
  if (!email) {
    return NextResponse.json(
      { error: "Your account does not have an e-mail address" },
      { status: 400 }
    );
  }

  const limit = await consumeNotifyAttempt(guard.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many e-mails. Try again in a few minutes." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  try {
    const trips = await prisma.trip.findMany({
      where: { userId: guard.user.id },
      include: {
        city: { select: { name: true, country: true } },
        days: { select: { id: true } },
      },
      orderBy: { startDate: "desc" },
    });

    const delivery = await sendTripListEmail({
      to: email,
      recipientName: guard.user.name,
      trips,
      siteUrl: process.env.BETTER_AUTH_URL ?? new URL(request.url).origin,
    });

    return NextResponse.json({
      ok: true,
      email,
      tripCount: trips.length,
      mode: delivery.mode,
      previewUrl: delivery.previewUrl,
    });
  } catch (error) {
    console.error("POST /api/trips/notify failed:", error);
    return NextResponse.json(
      { error: "Failed to send trip list e-mail" },
      { status: 500 }
    );
  }
}

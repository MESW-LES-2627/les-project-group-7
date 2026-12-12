"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function TripError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8">
      <div
        role="alert"
        className="rounded-xl border border-dashed border-slate-300 p-12 text-center"
      >
        <h1 className="text-lg font-medium text-slate-900">
          We could not load this trip
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          This can be your connection or a problem on our side. Try again; your
          itinerary is safe.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <Button asChild variant="outline">
            <Link href="/trips">Back to My trips</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

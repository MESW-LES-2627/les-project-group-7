"use client";

import { Button } from "@/components/ui/button";

export default function TripsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-dashed border-slate-300 p-12 text-center">
        <h1 className="text-lg font-medium text-slate-900">
          We could not load your trips
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Check your connection and try again. Your trips are safe.
        </p>
        <Button className="mt-4" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}

"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shown by any page without its own error.tsx when it fails to load. */
export default function AppError({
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
          We could not load this page
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          This can be your connection or a problem on our side. Try again; your
          data is safe.
        </p>
        <Button className="mt-4" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
